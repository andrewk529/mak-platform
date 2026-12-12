import { useState } from "react";
import { parseEther } from "ethers";
import { fmtEth } from "../web3";

export default function Admin({ state, send, busy }) {
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <CreateProperty send={send} busy={busy} />
      <div className="space-y-6">
        <DepositRent state={state} send={send} busy={busy} />
        <Offerings state={state} send={send} busy={busy} />
      </div>
    </div>
  );
}

function CreateProperty({ send, busy }) {
  const [f, setF] = useState({ name: "", location: "", shares: 1000, valuation: "50", price: "0.05", uri: "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const create = async () => {
    let newId;
    const ok = await send("Creating property", async ({ token }) => {
      newId = (await token.propertyCount()) + 1n;
      return token.createProperty(f.name, f.location, f.uri, BigInt(f.shares), parseEther(String(f.valuation)));
    });
    if (ok && Number(f.price) > 0) {
      await send("Opening offering", ({ market }) => market.openOffering(newId, parseEther(String(f.price))));
    }
    if (ok) setF({ ...f, name: "", location: "", uri: "" });
  };

  return (
    <div className="card">
      <h2 className="font-semibold mb-1">Add a property</h2>
      <p className="text-sm text-slate-500 mb-4">Creates the share token and, if you set a price, opens it for investors.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Name" className="sm:col-span-2"><input className="input" value={f.name} onChange={set("name")} placeholder="e.g. Demo Rowhome - 100 Example St" /></Field>
        <Field label="Location" className="sm:col-span-2"><input className="input" value={f.location} onChange={set("location")} placeholder="City, State" /></Field>
        <Field label="Total shares"><input className="input" type="number" min="1" value={f.shares} onChange={set("shares")} /></Field>
        <Field label="Valuation (ETH)"><input className="input" type="number" min="0" step="0.01" value={f.valuation} onChange={set("valuation")} /></Field>
        <Field label="Offering price per share (ETH)"><input className="input" type="number" min="0" step="0.0001" value={f.price} onChange={set("price")} /></Field>
        <Field label="Metadata URI (optional)"><input className="input" value={f.uri} onChange={set("uri")} placeholder="ipfs://…" /></Field>
      </div>
      <button className="btn-primary mt-4" disabled={busy || !f.name || !(Number(f.shares) > 0)} onClick={create}>
        Create property
      </button>
    </div>
  );
}

function DepositRent({ state, send, busy }) {
  const withHolders = state.properties.filter((p) => p.sold > 0n);
  const [id, setId] = useState(withHolders[0]?.id ?? 1);
  const [amount, setAmount] = useState("0.5");
  return (
    <div className="card">
      <h2 className="font-semibold mb-1">Distribute rent</h2>
      <p className="text-sm text-slate-500 mb-4">Splits the deposit across current shareholders by ownership. They claim it from My Portfolio.</p>
      {withHolders.length === 0 ? (
        <p className="text-sm text-slate-500">No property has shareholders yet.</p>
      ) : (
        <div className="flex flex-wrap gap-3 items-end">
          <Field label="Property" className="flex-1 min-w-40">
            <select className="input" value={id} onChange={(e) => setId(Number(e.target.value))}>
              {withHolders.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Amount (ETH)" className="w-32">
            <input className="input" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <button
            className="btn-primary"
            disabled={busy || !(Number(amount) > 0)}
            onClick={() => send("Depositing rent", ({ revenue }) => revenue.depositRevenue(id, { value: parseEther(String(amount)) }))}
          >
            Deposit
          </button>
        </div>
      )}
    </div>
  );
}

function Offerings({ state, send, busy }) {
  return (
    <div className="card">
      <h2 className="font-semibold mb-3">Offerings</h2>
      {state.properties.map((p) => (
        <div key={p.id} className="flex items-center justify-between border-t border-slate-100 py-2 text-sm">
          <span>
            #{p.id} {p.name} · {p.offeringOpen ? `${fmtEth(p.pricePerShare, 6)} ETH/share` : "closed"}
          </span>
          {p.offeringOpen && (
            <button className="btn-secondary" disabled={busy} onClick={() => send("Closing offering", ({ market }) => market.closeOffering(p.id))}>
              Close
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Field({ label, className = "", children }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}
