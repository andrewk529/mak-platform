/**
 * Small hand-built SVG charts for Market Insights: thin 2px lines, recessive
 * grid, direct end labels, and a hover crosshair with a tooltip.
 */
import { useMemo, useRef, useState } from "react";

const W = 720;
const PAD = { l: 40, r: 150, t: 14, b: 28 };

function useHover() {
  const ref = useRef(null);
  const [x, setX] = useState(null);
  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    setX(((e.clientX - r.left) / r.width) * W);
  };
  return { ref, x, onMove, onLeave: () => setX(null) };
}

/** Leverage index (0-100) over time, one line per submarket, seller/buyer bands shaded. */
export function IndexChart({ series, bands, height = 260 }) {
  const H = height;
  const dates = series[0]?.history.map((h) => h.date) || [];
  const n = dates.length;
  const xs = (i) => PAD.l + (i / Math.max(n - 1, 1)) * (W - PAD.l - PAD.r);
  const ys = (v) => PAD.t + (1 - v / 100) * (H - PAD.t - PAD.b);
  const hv = useHover();
  const idx = hv.x == null ? null : Math.max(0, Math.min(n - 1, Math.round(((hv.x - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1))));

  // end labels, nudged apart so they never overlap
  const ends = useMemo(() => {
    const e = series.map((s) => ({ s, y: ys(s.history[n - 1]?.index ?? 50) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < e.length; i++) e[i].y = Math.max(e[i].y, e[i - 1].y + 14);
    return e;
  }, [series, n]);

  const years = dates.map((d, i) => [d, i]).filter(([d]) => d.endsWith("-01"));

  return (
    <div className="relative overflow-x-auto">
      <svg
        ref={hv.ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto min-w-[620px]"
        role="img"
        aria-label="Market Leverage Index by submarket over time"
        onMouseMove={hv.onMove}
        onMouseLeave={hv.onLeave}
      >
        <rect x={PAD.l} y={ys(100)} width={W - PAD.l - PAD.r} height={ys(bands.seller) - ys(100)} fill="#f4f3ef" />
        <rect x={PAD.l} y={ys(bands.buyer)} width={W - PAD.l - PAD.r} height={ys(0) - ys(bands.buyer)} fill="#f4f3ef" />
        {[0, bands.buyer, bands.seller, 100].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={ys(v)} y2={ys(v)} stroke="#e2e2de" />
            <text x={PAD.l - 6} y={ys(v) + 4} textAnchor="end" fontSize="11" fill="#666">{v}</text>
          </g>
        ))}
        <text x={PAD.l + 6} y={ys(100) + 14} fontSize="11" fill="#666" stroke="#f4f3ef" strokeWidth="4" paintOrder="stroke">Seller leverage</text>
        <text x={PAD.l + 6} y={ys(0) - 6} fontSize="11" fill="#666" stroke="#f4f3ef" strokeWidth="4" paintOrder="stroke">Buyer leverage</text>
        {years.map(([d, i]) => (
          <text key={d} x={xs(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#666">{d.slice(0, 4)}</text>
        ))}
        {series.map((s) => (
          <polyline
            key={s.name}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            strokeLinejoin="round"
            points={s.history.map((h, i) => `${xs(i)},${ys(h.index)}`).join(" ")}
          />
        ))}
        {ends.map(({ s, y }) => (
          <g key={s.name}>
            <circle cx={xs(n - 1)} cy={ys(s.history[n - 1].index)} r="4" fill={s.color} stroke="#fff" strokeWidth="2" />
            <text x={xs(n - 1) + 10} y={y + 4} fontSize="12" fill="#191919">
              {s.name} <tspan fill="#666">{s.history[n - 1].index.toFixed(1)}</tspan>
            </text>
          </g>
        ))}
        {idx != null && (
          <g>
            <line x1={xs(idx)} x2={xs(idx)} y1={PAD.t} y2={H - PAD.b} stroke="#999" strokeDasharray="3 3" />
            {series.map((s) => (
              <circle key={s.name} cx={xs(idx)} cy={ys(s.history[idx].index)} r="4" fill={s.color} stroke="#fff" strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
      {idx != null && (
        <div
          className="pointer-events-none absolute top-2 rounded-md bg-white/95 shadow px-3 py-2 text-xs border border-slate-200"
          style={{ left: `${Math.min((xs(idx) / W) * 100, 62)}%` }}
        >
          <div className="font-semibold mb-1">{dates[idx]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
              <span className="text-slate-600">{s.name}</span>
              <span className="ml-auto pl-3 font-medium">{s.history[idx].index.toFixed(1)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Rate impact vs months of supply: the S-curve, its 90% band and where each submarket sits. */
export function TippingChart({ tp, points, height = 260 }) {
  const H = height;
  const c = tp.curve;
  const xMin = c[0].mos, xMax = c[c.length - 1].mos;
  const yMax = Math.max(...c.map((p) => p.high)) * 1.08;
  const xs = (m) => PAD.l + ((m - xMin) / (xMax - xMin)) * (W - PAD.l - PAD.r);
  const ys = (v) => PAD.t + (1 - v / yMax) * (H - PAD.t - PAD.b);
  const hv = useHover();
  const near = hv.x == null ? null : c.reduce((best, p) => (Math.abs(xs(p.mos) - hv.x) < Math.abs(xs(best.mos) - hv.x) ? p : best), c[0]);
  const band = c.map((p) => `${xs(p.mos)},${ys(p.high)}`).join(" ") + " " + [...c].reverse().map((p) => `${xs(p.mos)},${ys(p.low)}`).join(" ");
  const ticks = [];
  for (let m = Math.ceil(xMin); m <= xMax; m++) ticks.push(m);
  const yTicks = [0, yMax / 2, yMax].map((v) => Math.round(v * 10) / 10);

  return (
    <div className="relative overflow-x-auto">
      <svg ref={hv.ref} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[620px]" role="img"
        aria-label="Rate sensitivity by months of supply" onMouseMove={hv.onMove} onMouseLeave={hv.onLeave}>
        <rect x={xs(tp.ci90[0])} y={PAD.t} width={xs(tp.ci90[1]) - xs(tp.ci90[0])} height={H - PAD.t - PAD.b} fill="#257de0" opacity="0.07" />
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={ys(v)} y2={ys(v)} stroke="#e2e2de" />
            <text x={PAD.l - 6} y={ys(v) + 4} textAnchor="end" fontSize="11" fill="#666">{v}</text>
          </g>
        ))}
        {ticks.map((m) => (
          <text key={m} x={xs(m)} y={H - 8} textAnchor="middle" fontSize="11" fill="#666">{m}</text>
        ))}
        <text x={W - PAD.r + 10} y={H - 8} fontSize="11" fill="#666">months of supply</text>
        <polygon points={band} fill="#e9e7e1" />
        <line x1={xs(tp.months_of_supply)} x2={xs(tp.months_of_supply)} y1={PAD.t} y2={H - PAD.b} stroke="#999" strokeDasharray="4 3" />
        <text x={xs(tp.months_of_supply) + 4} y={PAD.t + 12} fontSize="11" fill="#666">tipping point {tp.months_of_supply.toFixed(1)}</text>
        <polyline fill="none" stroke="#191919" strokeWidth="2" points={c.map((p) => `${xs(p.mos)},${ys(p.impact)}`).join(" ")} />
        {points.map((p) => (
          <g key={p.name}>
            <circle cx={xs(p.mos)} cy={ys(p.impact)} r="6" fill={p.color} stroke="#fff" strokeWidth="2" />
          </g>
        ))}
        {points.map((p) => {
          // label below-right of its own dot (the curve rises to the right, so that space is free)
          const x = xs(p.mos);
          const left = x > W - 150; // the right gutter has room for most labels
          return (
            <text key={p.name} x={left ? x - 10 : x + 10} y={ys(p.impact) + 22} textAnchor={left ? "end" : "start"}
              fontSize="12" fill="#191919" stroke="#fff" strokeWidth="4" paintOrder="stroke">
              {p.name} <tspan fill="#666">{p.mos.toFixed(1)} mo</tspan>
            </text>
          );
        })}
      </svg>
      {near && (
        <div className="pointer-events-none absolute top-2 rounded-md bg-white/95 shadow px-3 py-2 text-xs border border-slate-200"
          style={{ left: `${Math.min((xs(near.mos) / W) * 100, 62)}%` }}>
          <div className="font-semibold">{near.mos.toFixed(1)} months of supply</div>
          <div>Sale-to-list falls <b>{near.impact.toFixed(2)} pts</b> per +1pt rate move</div>
          <div className="text-slate-500">90% band {near.low.toFixed(2)}–{near.high.toFixed(2)}</div>
        </div>
      )}
    </div>
  );
}
