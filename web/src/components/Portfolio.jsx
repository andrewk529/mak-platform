import { useState } from "react";
import { formatEther, parseEther } from "ethers";
import { fmtEth, postJson } from "../web3";

export default function Portfolio({ ctx, state, send, busy, refresh, notify, setBusy }) {
  const holdings = state.properties.filter((p) => p.balance > 0n || p.claimable > 0n);
  const totalClaimable = holdings.reduce((s, p) => s + p.claimable, 0n);
  const myListings = state.listings.filter((l) => l.seller.toLowerCase() === ctx.address.toLowerCase());

  if (holdings.length === 0) {
    return <p className="text-slate-500">You don't own any shares yet. Buy some on the Properties tab or the Marketplace.</p>;
  }

  const simulateRent = async (propertyId) => {
    setBusy(true);
    try {
      const r = await postJson("/api/simulate-rent", { propertyId });
      await ctx.provider.waitForTransaction(r.txHash, 1, 120_000);
      notify("ok", `Rent of ${fmtEth(BigInt(r.amount), 6)} ETH paid to all shareholders. Claim your share below.`);
      await refresh();
    } catch (e) {
      notify("error", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {ctx.guest && (
        <div className="card bg-emerald-50 border-emerald-200 text-sm">
          <div className="font-semibold mb-1">Demo: see rent arrive</div>
          <p className="text-slate-600 mb-3">
            In production, the property manager deposits each month's rent. Here you can trigger a small payment, then
            claim your share.
          </p>
          <div className="flex flex-wrap gap-2">
            {holdings.filter((p) => p.balance > 0n).map((p) => (
              <button key={p.id} className="btn-secondary" disabled={busy} onClick={() => simulateRent(p.id)}>
                Pay rent on {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid sm:grid-cols-3 gap-4">
        <Stat label="Properties held" value={holdings.filter((p) => p.balance > 0n).length} />
        <Stat
          label="Shares held"
          value={holdings.reduce((s, p) => s + p.balance, 0n).toString()}
        />
        <Stat label="Rent ready to claim" value={`${fmtEth(totalClaimable, 6)} ETH`} />
      </div>

      <div className="card overflow-x-auto">
        <h2 className="font-semibold mb-3">Holdings</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="py-2">Property</th>
              <th className="py-2 text-right">Shares</th>
              <th className="py-2 text-right">Ownership</th>
              <th className="py-2 text-right">Claimable rent</th>
              <th className="py-2"></th>
            </tr>
          </thead>
          <tbody>
            {holdings.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="py-3">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.location}</div>
                </td>
                <td className="py-3 text-right">{p.balance.toString()}</td>
                <td className="py-3 text-right">
                  {(Number((p.balance * 10000n) / p.maxShares) / 100).toFixed(2)}%
                </td>
                <td className="py-3 text-right">{fmtEth(p.claimable, 6)} ETH</td>
                <td className="py-3 text-right">
                  <button
                    className="btn-primary"
                    disabled={busy || p.claimable === 0n}
                    onClick={() => send("Claiming rent", ({ revenue }) => revenue.claim(p.id))}
                  >
                    Claim
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SellForm ctx={ctx} state={state} holdings={holdings.filter((p) => p.balance > 0n)} send={send} busy={busy} />

      {myListings.length > 0 && (
        <div className="card">
          <h2 className="font-semibold mb-3">My open listings</h2>
          {myListings.map((l) => {
            const p = state.properties.find((x) => x.id === l.propertyId);
            return (
              <div key={l.id} className="flex items-center justify-between border-t border-slate-100 py-2 text-sm">
                <span>
                  #{l.id} · {p?.name} · {l.remaining.toString()} shares @ {fmtEth(l.pricePerShare, 6)} ETH
                </span>
                <button
                  className="btn-secondary"
                  disabled={busy}
                  onClick={() => send("Cancelling listing", ({ market }) => market.cancelListing(l.id))}
                >
                  Cancel
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SellForm({ ctx, state, holdings, send, busy }) {
  const [propertyId, setPropertyId] = useState(holdings[0]?.id ?? 1);
  const [amount, setAmount] = useState(5);
  const start = holdings[0]?.pricePerShare;
  const [price, setPrice] = useState(start ? formatEther(start) : "0.001");
  if (holdings.length === 0) return null;

  const list = async () => {
    if (!state.approved) {
      const ok = await send("Approving marketplace", async ({ token, market }) =>
        token.setApprovalForAll(await market.getAddress(), true),
      );
      if (!ok) return;
    }
    await send("Listing shares", ({ market }) => market.list(propertyId, BigInt(amount), parseEther(String(price))));
  };

  return (
    <div className="card">
      <h2 className="font-semibold mb-1">Sell shares</h2>
      <p className="text-sm text-slate-500 mb-3">
        Shares stay in your wallet, still earning rent, until someone buys them. The platform keeps a{" "}
        {Number(state.feeBps) / 100}% fee on each sale.
        {!state.approved && " The first listing asks you to approve the marketplace once."}
      </p>
      <div className="grid sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="label">Property</label>
          <select className="input" value={propertyId} onChange={(e) => setPropertyId(Number(e.target.value))}>
            {holdings.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Shares</label>
          <input className="input" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <label className="label">Price per share (ETH)</label>
          <input className="input" type="number" step="0.0001" min="0" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <button className="btn-primary" disabled={busy || !(Number(amount) > 0) || !(Number(price) > 0)} onClick={list}>
          List for sale
        </button>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
    </div>
  );
}
