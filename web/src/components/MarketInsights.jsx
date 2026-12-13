import { TrendingUp, Info, ExternalLink, FileText } from "lucide-react";
import { insights, seriesColor, readTone, fmtSigned, MODEL_APP_URL } from "../market/insights";
import { IndexChart, TippingChart } from "./charts.jsx";

const MODEL_NAMES = {
  str: "S-curve (rate effect switches on with supply)",
  varying_coef: "Free-form curve",
  linear: "One fixed rate effect",
  gbm: "Gradient-boosted trees",
  mean_rev: "Mean reversion only",
};

/** Market Insights: the leverage model's read on each submarket, with its uncertainty. */
export default function MarketInsights() {
  const d = insights;
  const series = d.submarkets.map((s) => ({ ...s, color: seriesColor(s.name) }));
  const points = series
    .filter((s) => s.months_of_supply != null && s.tipping)
    .map((s) => ({ name: s.name, color: s.color, mos: s.months_of_supply, impact: -s.tipping.stl_pts_per_1pt_rate }));
  const towns = Object.entries(d.locations || {});

  return (
    <div className="space-y-6">
      {d.is_demo && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 text-sm flex gap-2">
          <Info size={18} className="shrink-0 mt-0.5" />
          <div>
            <strong>Illustrative data.</strong> These numbers come from the model running on synthetic demo markets,
            to show how it works. They are not readings of any real market
            {towns.length ? ` - including ${towns.map(([t]) => t).join(", ")}, which are only paired with demo submarkets` : ""}.
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold flex items-center gap-2"><TrendingUp size={20} /> Market Insights</h2>
          <div className="flex flex-wrap gap-2">
            <a href="papers/MAK_Working_Paper_001.pdf" target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">
              <FileText size={14} /> Methodology (Working Paper 001)
            </a>
            <a href={MODEL_APP_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">
              Open the full model <ExternalLink size={14} />
            </a>
          </div>
        </div>
        <p className="text-sm text-slate-500">
          The MAK Market Leverage Index measures who has the upper hand in each submarket, from 0 (buyers) to 100
          (sellers), built from rates, local jobs, and supply and demand. It is a leverage gauge, not a price forecast.
          {d.submarkets[0]?.as_of ? ` As of ${d.submarkets[0].as_of}.` : ""}
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {series.map((s) => (
          <SubmarketCard key={s.name} s={s} towns={towns.filter(([, n]) => n === s.name).map(([t]) => t)} />
        ))}
      </div>

      <div className="card">
        <h3 className="font-semibold mb-1">Leverage index over time</h3>
        <p className="text-xs text-slate-500 mb-2">Above {d.bands.seller}: seller leverage. Below {d.bands.buyer}: buyer leverage. Hover for values.</p>
        <IndexChart series={series} bands={d.bands} />
      </div>

      {d.tipping_point && (
        <div className="card">
          <h3 className="font-semibold mb-1">Where rates start to bite</h3>
          <p className="text-xs text-slate-500 mb-2">
            Drop in sale-to-list (percentage points over 3 months) for a 1-point rise in mortgage rates, by months of
            supply. Rate sensitivity switches on around <b>{d.tipping_point.months_of_supply.toFixed(1)} months</b> (90%
            interval {d.tipping_point.ci90[0].toFixed(1)}–{d.tipping_point.ci90[1].toFixed(1)}, shaded blue). Grey band:
            90% bootstrap range of the curve.
          </p>
          <TippingChart tp={d.tipping_point} points={points} />
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {d.model_comparison && (
          <div className="card">
            <h3 className="font-semibold mb-1">Does the model forecast?</h3>
            <p className="text-xs text-slate-500 mb-3">
              Walk-forward test: each model is refit using only data available at the time and forecasts the next
              3-month change in sale-to-list. Score = share of the moves explained, versus assuming no change.
            </p>
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr><th className="py-1">Model</th><th className="py-1 text-right">Explained</th><th className="py-1 text-right">Direction right</th></tr>
              </thead>
              <tbody>
                {[...d.model_comparison].sort((a, b) => b.oos_r2 - a.oos_r2).map((m) => (
                  <tr key={m.model} className="border-t border-slate-100">
                    <td className="py-1.5">{MODEL_NAMES[m.model] || m.model}</td>
                    <td className="py-1.5 text-right font-medium">{(100 * m.oos_r2).toFixed(0)}%</td>
                    <td className="py-1.5 text-right">{m.hit_rate == null ? "–" : `${(100 * m.hit_rate).toFixed(0)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d.lockin && (
          <div className="card">
            <h3 className="font-semibold mb-1">Rate lock-in</h3>
            <p className="text-sm text-slate-600">
              Owners hold on to cheap mortgages. When market rates sit more than{" "}
              <b>{d.lockin.threshold_gap.toFixed(2)} points</b> above the average outstanding rate (90% interval{" "}
              {d.lockin.ci90[0].toFixed(2)}–{d.lockin.ci90[1].toFixed(2)}), new listings fall an extra{" "}
              <b>{d.lockin.extra_drop_pct_per_pt.toFixed(0)}%</b> per point.
            </p>
            <p className="text-sm text-slate-600 mt-2">
              Today's gap: <b>{d.lockin.current_gap.toFixed(2)} points</b> -{" "}
              {d.lockin.current_gap > d.lockin.threshold_gap ? "past the threshold, so supply is being held back." : "below the threshold."}
            </p>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Source: {d.source}. Generated {d.generated_at.slice(0, 10)}. Intervals come from autocorrelation-robust (Newey-West)
        standard errors and a 12-month block bootstrap. Not investment advice.
      </p>
    </div>
  );
}

function SubmarketCard({ s, towns }) {
  const t = s.tipping;
  return (
    <div className="card">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
        {s.name}
      </div>
      {towns.length > 0 && <div className="text-xs text-slate-400">Demo pairing: {towns.join(", ")}</div>}
      <div className="flex items-end gap-3 mt-2">
        <div className="text-4xl font-bold leading-none">{s.index.toFixed(1)}</div>
        <div className="text-sm text-slate-500 pb-0.5">{fmtSigned(s.change_3m)} in 3 mo</div>
      </div>
      <span className={`inline-block mt-2 text-xs font-medium px-2 py-0.5 rounded ${readTone(s.read)}`}>{s.read}</span>
      <dl className="grid grid-cols-2 gap-y-1.5 text-sm mt-4">
        {s.rate_beta && (
          <>
            <dt className="text-slate-500">Rate sensitivity</dt>
            <dd className="text-right">
              {s.rate_beta.value.toFixed(2)}{" "}
              <span className="text-slate-400 text-xs">({s.rate_beta.ci95[0].toFixed(2)}–{s.rate_beta.ci95[1].toFixed(2)})</span>
            </dd>
            <dt className="text-slate-500">Shows up after</dt>
            <dd className="text-right">{s.rate_beta.lag_months} months</dd>
          </>
        )}
        {s.months_of_supply != null && (
          <>
            <dt className="text-slate-500">Months of supply</dt>
            <dd className="text-right">{s.months_of_supply.toFixed(1)}</dd>
          </>
        )}
        {t && (
          <>
            <dt className="text-slate-500">To tipping point</dt>
            <dd className="text-right">
              {t.months_to_tipping > 0 ? `${t.months_to_tipping.toFixed(1)} mo away` : `${(-t.months_to_tipping).toFixed(1)} mo past`}
            </dd>
            <dt className="text-slate-500">Chance it's past</dt>
            <dd className="text-right">{(100 * t.prob_past_tipping).toFixed(0)}%</dd>
          </>
        )}
        {s.regime && (
          <>
            <dt className="text-slate-500">Regime</dt>
            <dd className="text-right">{s.regime.state} <span className="text-slate-400 text-xs">({(100 * s.regime.prob_cold).toFixed(0)}% cold)</span></dd>
          </>
        )}
      </dl>
    </div>
  );
}
