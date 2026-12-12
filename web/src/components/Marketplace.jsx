import { useState } from "react";
import { fmtEth, shortAddr } from "../web3";

export default function Marketplace({ ctx, state, send, busy }) {
  if (state.listings.length === 0) {
    return <p className="text-slate-500">No shares listed for resale right now. Holders can list shares from My Portfolio.</p>;
  }
  return (
    <div className="card overflow-x-auto">
      <h2 className="font-semibold mb-3">Shares for resale</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-slate-500">
          <tr>
            <th className="py-2">Property</th>
            <th className="py-2">Seller</th>
            <th className="py-2 text-right">Available</th>
            <th className="py-2 text-right">Price / share</th>
            <th className="py-2 text-right">Buy</th>
          </tr>
        </thead>
        <tbody>
          {state.listings.map((l) => (
            <ListingRow key={l.id} l={l} ctx={ctx} state={state} send={send} busy={busy} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ListingRow({ l, ctx, state, send, busy }) {
  const [amount, setAmount] = useState(1);
  const p = state.properties.find((x) => x.id === l.propertyId);
  const own = l.seller.toLowerCase() === ctx.address.toLowerCase();
  const qty = BigInt(Math.max(0, Math.floor(Number(amount) || 0)));
  const cost = l.pricePerShare * qty;

  return (
    <tr className="border-t border-slate-100">
      <td className="py-3">
        <div className="font-medium">{p?.name}</div>
        <div className="text-xs text-slate-500">
          Offering price: {p?.offeringOpen ? `${fmtEth(p.pricePerShare, 6)} ETH` : "closed"}
        </div>
      </td>
      <td className="py-3">{own ? "You" : shortAddr(l.seller)}</td>
      <td className="py-3 text-right">{l.remaining.toString()}</td>
      <td className="py-3 text-right">{fmtEth(l.pricePerShare, 6)} ETH</td>
      <td className="py-3">
        {own ? (
          <span className="block text-right text-slate-400">Your listing</span>
        ) : (
          <div className="flex justify-end gap-2">
            <input
              className="input w-20"
              type="number"
              min="1"
              max={l.remaining.toString()}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <button
              className="btn-primary whitespace-nowrap"
              disabled={busy || qty === 0n || qty > l.remaining}
              onClick={() => send(`Buying ${qty} shares`, ({ market }) => market.buyListing(l.id, qty, { value: cost }))}
            >
              {fmtEth(cost)} ETH
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
