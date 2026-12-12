import { useCallback, useEffect, useState } from "react";
import { Building2, Wallet, Store, Shield, Calculator, RefreshCw, LogOut } from "lucide-react";
import { connectLocal, connectWallet, loadState, explainError, fmtEth, shortAddr, DEMO_ACCOUNTS } from "./web3";
import Properties from "./components/Properties.jsx";
import Portfolio from "./components/Portfolio.jsx";
import Marketplace from "./components/Marketplace.jsx";
import Admin from "./components/Admin.jsx";
import MortgageCalculator from "./components/MortgageCalculator.jsx";

const TABS = [
  { id: "properties", label: "Properties", icon: Building2 },
  { id: "portfolio", label: "My Portfolio", icon: Wallet },
  { id: "market", label: "Marketplace", icon: Store },
  { id: "admin", label: "Admin", icon: Shield, adminOnly: true },
  { id: "mortgage", label: "Mortgage Calculator", icon: Calculator, offline: true },
];

export default function App() {
  const [ctx, setCtx] = useState(null);
  const [state, setState] = useState(null);
  const [tab, setTab] = useState("properties");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [localAccount, setLocalAccount] = useState(1);

  const notify = (kind, text) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 6000);
  };

  const refresh = useCallback(async (c = ctx) => {
    if (!c) return;
    try {
      setState(await loadState(c));
    } catch (e) {
      notify("error", explainError(e, c));
    }
  }, [ctx]);

  useEffect(() => {
    if (!window.ethereum || ctx?.mode !== "wallet") return;
    const reload = () => window.location.reload();
    window.ethereum.on?.("accountsChanged", reload);
    window.ethereum.on?.("chainChanged", reload);
    return () => {
      window.ethereum.removeListener?.("accountsChanged", reload);
      window.ethereum.removeListener?.("chainChanged", reload);
    };
  }, [ctx]);

  const connect = async (mode, index = localAccount) => {
    setBusy(true);
    try {
      const c = mode === "local" ? { ...(await connectLocal(index)), mode } : { ...(await connectWallet()), mode };
      setCtx(c);
      await refresh(c);
    } catch (e) {
      notify("error", explainError(e));
    } finally {
      setBusy(false);
    }
  };

  /** Runs a transaction, waits for it, refreshes, and reports the result. */
  const send = async (label, fn) => {
    setBusy(true);
    try {
      const tx = await fn(ctx);
      await tx.wait();
      notify("ok", `${label} confirmed.`);
      await refresh();
      return true;
    } catch (e) {
      notify("error", `${label} failed: ${explainError(e, ctx)}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const visibleTabs = TABS.filter((t) => !t.adminOnly || state?.isAdmin);
  const page = { ctx, state, send, busy };

  return (
    <div className="min-h-screen">
      <header className="bg-gradient-to-r from-emerald-700 to-teal-600 text-white">
        <div className="max-w-6xl mx-auto px-4 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">MAK Platform</h1>
            <p className="text-emerald-100 text-sm">Fractional real estate ownership · Testnet MVP</p>
          </div>
          {ctx ? (
            <div className="flex items-center gap-3 text-sm">
              <div className="text-right">
                <div className="font-medium">
                  {ctx.mode === "local" ? DEMO_ACCOUNTS[localAccount] || `Account ${localAccount}` : "Wallet"} ·{" "}
                  {shortAddr(ctx.address)}
                </div>
                <div className="text-emerald-100">
                  {state ? `${fmtEth(state.ethBalance)} ETH` : "…"} · {ctx.dep.network} (chain {ctx.chainId.toString()})
                </div>
              </div>
              <button className="btn bg-white/15 hover:bg-white/25" onClick={() => refresh()} title="Refresh">
                <RefreshCw size={16} />
              </button>
              <button className="btn bg-white/15 hover:bg-white/25" onClick={() => { setCtx(null); setState(null); }} title="Disconnect">
                <LogOut size={16} />
              </button>
            </div>
          ) : null}
        </div>
        <nav className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {visibleTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-4 py-2 text-sm rounded-t-lg whitespace-nowrap ${
                tab === id ? "bg-slate-50 text-emerald-800 font-semibold" : "text-emerald-50 hover:bg-white/10"
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {tab === "mortgage" ? (
          <div className="-mx-4 -my-6"><MortgageCalculator /></div>
        ) : !ctx ? (
          <ConnectPanel busy={busy} connect={connect} localAccount={localAccount} setLocalAccount={setLocalAccount} />
        ) : !state ? (
          <p className="text-slate-500">Loading…</p>
        ) : tab === "properties" ? (
          <Properties {...page} />
        ) : tab === "portfolio" ? (
          <Portfolio {...page} />
        ) : tab === "market" ? (
          <Marketplace {...page} />
        ) : tab === "admin" && state.isAdmin ? (
          <Admin {...page} />
        ) : null}
      </main>

      {toast && (
        <div
          className={`fixed bottom-4 right-4 max-w-md rounded-lg px-4 py-3 text-sm shadow-lg ${
            toast.kind === "ok" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function ConnectPanel({ busy, connect, localAccount, setLocalAccount }) {
  return (
    <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto mt-6">
      <div className="card">
        <h2 className="font-semibold text-lg mb-1">Local demo</h2>
        <p className="text-sm text-slate-500 mb-4">
          Uses the free local testnet (<code>npx hardhat node</code>) and its pre-funded test accounts. No wallet needed.
        </p>
        <label className="label">Act as</label>
        <select className="input mb-4" value={localAccount} onChange={(e) => setLocalAccount(Number(e.target.value))}>
          {DEMO_ACCOUNTS.map((name, i) => (
            <option key={i} value={i}>{name}</option>
          ))}
        </select>
        <button className="btn-primary w-full" disabled={busy} onClick={() => connect("local")}>
          Enter demo
        </button>
      </div>
      <div className="card">
        <h2 className="font-semibold text-lg mb-1">Browser wallet</h2>
        <p className="text-sm text-slate-500 mb-4">
          Connect MetaMask on a network where the platform is deployed (Sepolia testnet or your local node).
        </p>
        <button className="btn-secondary w-full" disabled={busy} onClick={() => connect("wallet")}>
          <Wallet size={16} /> Connect wallet
        </button>
      </div>
      <p className="md:col-span-2 text-xs text-slate-400 text-center">
        Testnet software for demonstration only. Not an offer to sell securities.
      </p>
    </div>
  );
}
