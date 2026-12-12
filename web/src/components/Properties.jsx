import { useState } from "react";
import { MapPin, TrendingUp } from "lucide-react";
import { fmtEth } from "../web3";
import { insightFor, insights, readTone } from "../market/insights";

export default function Properties({ state, send, busy, openInsights }) {
  if (state.properties.length === 0) {
    return <p className="text-slate-500">No properties yet. An admin can add one from the Admin tab.</p>;
  }
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
      {state.properties.map((p) => (
        <PropertyCard key={p.id} p={p} send={send} busy={busy} openInsights={openInsights} />
      ))}
    </div>
  );
}

function PropertyCard({ p, send, busy, openInsights }) {
  const [amount, setAmount] = useState(10);
  const available = p.maxShares - p.sold;
  const pctSold = p.maxShares > 0n ? Number((p.sold * 10000n) / p.maxShares) / 100 : 0;
  const qty = BigInt(Math.max(0, Math.floor(Number(amount) || 0)));
  const cost = p.pricePerShare * qty;

  return (
    <div className="card flex flex-col">
      <div className="text-xs text-slate-400">Property #{p.id}</div>
      <h3 className="font-semibold text-lg leading-tight">{p.name}</h3>
      <div className="flex items-center gap-1 text-sm text-slate-500 mb-3">
        <MapPin size={14} /> {p.location || "-"}
      </div>

      <dl className="grid grid-cols-2 gap-y-2 text-sm mb-3">
        <dt className="text-slate-500">Valuation</dt>
        <dd className="text-right font-medium">{fmtEth(p.valuationWei)} ETH</dd>
        <dt className="text-slate-500">Price / share</dt>
        <dd className="text-right font-medium">{p.offeringOpen ? `${fmtEth(p.pricePerShare, 6)} ETH` : "Not offered"}</dd>
        <dt className="text-slate-500">Rent paid out</dt>
        <dd className="text-right font-medium">{fmtEth(p.deposited)} ETH</dd>
        <dt className="text-slate-500">You own</dt>
        <dd className="text-right font-medium">{p.balance.toString()} shares</dd>
      </dl>

      <MarketRead location={p.location} openInsights={openInsights} />

      <div className="mb-1 flex justify-between text-xs text-slate-500">
        <span>{p.sold.toString()} / {p.maxShares.toString()} shares sold</span>
        <span>{pctSold}%</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden mb-4">
        <div className="h-full bg-emerald-500" style={{ width: `${pctSold}%` }} />
      </div>

      {p.offeringOpen && available > 0n ? (
        <div className="mt-auto">
          <label className="label">Shares to buy (max {available.toString()})</label>
          <div className="flex gap-2">
            <input
              className="input"
              type="number"
              min="1"
              max={available.toString()}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <button
              className="btn-primary whitespace-nowrap"
              disabled={busy || qty === 0n || qty > available}
              onClick={() => send(`Buying ${qty} shares`, ({ market }) => market.buyShares(p.id, qty, { value: cost }))}
            >
              Buy · {fmtEth(cost)} ETH
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-auto text-sm text-slate-500">{available === 0n ? "Fully sold." : "Offering closed."}</p>
      )}
    </div>
  );
}

/** The leverage model's read on this property's submarket, from Market Insights. */
function MarketRead({ location, openInsights }) {
  const m = insightFor(location);
  if (!m) return null;
  const tp = m.tipping;
  return (
    <button
      type="button"
      onClick={openInsights}
      className="mb-3 w-full text-left rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-sm"
      title="Open Market Insights"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-slate-600"><TrendingUp size={14} /> Market read</span>
        <span className={`text-xs font-medium px-2 py-0.5 rounded ${readTone(m.read)}`}>
          {m.read} · {m.index.toFixed(0)}
        </span>
      </div>
      {tp && (
        <div className="text-xs text-slate-500 mt-1">
          {tp.months_to_tipping > 0
            ? `${tp.months_to_tipping.toFixed(1)} months of supply before rates start to bite`
            : `Past the supply tipping point: rates hit prices hard here`}
        </div>
      )}
      {insights.is_demo && <div className="text-[11px] text-amber-700 mt-1">Illustrative demo data</div>}
    </button>
  );
}
