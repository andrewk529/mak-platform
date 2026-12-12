import { useState } from "react";
import { MapPin } from "lucide-react";
import { fmtEth } from "../web3";

export default function Properties({ state, send, busy }) {
  if (state.properties.length === 0) {
    return <p className="text-slate-500">No properties yet. An admin can add one from the Admin tab.</p>;
  }
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
      {state.properties.map((p) => (
        <PropertyCard key={p.id} p={p} send={send} busy={busy} />
      ))}
    </div>
  );
}

function PropertyCard({ p, send, busy }) {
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
