import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, Wallet, Store, Shield, Calculator, RefreshCw, LogOut, Play, RotateCcw, TrendingUp } from "lucide-react";
import {
  connectLocal,
  connectWallet,
  connectSandbox,
  loadState,
  explainError,
  fmtEth,
  shortAddr,
  DEMO_ACCOUNTS,
} from "./web3";
import Properties from "./components/Properties.jsx";
import Portfolio from "./components/Portfolio.jsx";
import Marketplace from "./components/Marketplace.jsx";
import Admin from "./components/Admin.jsx";
import MortgageCalculator from "./components/MortgageCalculator.jsx";
import MarketInsights from "./components/MarketInsights.jsx";

const TABS = [
  { id: "properties", label: "Properties", icon: Building2 },
  { id: "portfolio", label: "My Portfolio", icon: Wallet },
  { id: "market", label: "Marketplace", icon: Store },
  { id: "admin", label: "Admin", icon: Shield, adminOnly: true },
  { id: "insights", label: "Market Insights", icon: TrendingUp, offline: true },
  { id: "mortgage", label: "Mortgage Calculator", icon: Calculator, offline: true },
];

/** The public site starts the in-browser demo straight away (set at build time). */
const AUTOSTART = import.meta.env.VITE_DEMO_AUTOSTART === "true";

export default function App() {
  const [ctx, setCtx] = useState(null);
  const sandboxRef = useRef(null); // the in-browser chain, kept across account switches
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

  const [booting, setBooting] = useState(false);

  /** Starts (or reuses) the chain that runs inside this page. The EVM code loads only now. */
  const getSandbox = async (fresh = false) => {
    if (sandboxRef.current && !fresh) return sandboxRef.current;
    setBooting(true);
    try {
      const { bootSandbox } = await import("./sandbox/index.js");
      sandboxRef.current = await bootSandbox();
      return sandboxRef.current;
    } finally {
      setBooting(false);
    }
  };

  const connect = async (mode, index = localAccount, { fresh = false } = {}) => {
    setBusy(true);
    try {
      let c;
      if (mode === "sandbox") c = { ...(await connectSandbox(await getSandbox(fresh), index)), mode };
      else if (mode === "local") c = { ...(await connectLocal(index)), mode };
      else c = { ...(await connectWallet()), mode };
      setLocalAccount(index);
      setCtx(c);
      await refresh(c);
    } catch (e) {
      notify("error", explainError(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (AUTOSTART) connect("sandbox", 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
                <div className="font-medium flex items-center gap-2 justify-end">
                  {ctx.mode === "sandbox" ? (
                    <select
                      aria-label="Act as"
                      className="bg-white/15 rounded px-2 py-0.5 text-white"
                      value={localAccount}
                      disabled={busy}
                      onChange={(e) => connect("sandbox", Number(e.target.value))}
                    >
                      {DEMO_ACCOUNTS.map((name, i) => (
                        <option key={i} value={i} className="text-slate-900">{name}</option>
                      ))}
                    </select>
                  ) : (
                    <span>{ctx.mode === "local" ? DEMO_ACCOUNTS[localAccount] || `Account ${localAccount}` : "Wallet"}</span>
                  )}
                  <span>· {shortAddr(ctx.address)}</span>
                </div>
                <div className="text-emerald-100">
                  {state ? `${fmtEth(state.ethBalance)} ETH` : "…"} · {ctx.dep.network} (chain {ctx.chainId.toString()})
                </div>
              </div>
              <button className="btn bg-white/15 hover:bg-white/25" onClick={() => refresh()} title="Refresh">
                <RefreshCw size={16} />
              </button>
              {ctx.mode === "sandbox" && (
                <button
                  className="btn bg-white/15 hover:bg-white/25"
                  disabled={busy}
                  onClick={() => connect("sandbox", localAccount, { fresh: true })}
                  title="Reset the demo chain"
                >
                  <RotateCcw size={16} />
                </button>
              )}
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

      {ctx?.mode === "sandbox" && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 text-sm">
          <div className="max-w-6xl mx-auto px-4 py-2">
            <strong>Demo mode.</strong> A test blockchain is running inside your browser with the platform's real
            contracts. Switch between the admin and investors above. Nothing is real money; the reset button or a
            page reload starts over.
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 py-6">
        {tab === "mortgage" ? (
          <div className="-mx-4 -my-6"><MortgageCalculator /></div>
        ) : tab === "insights" ? (
          <MarketInsights />
        ) : booting ? (
          <p className="text-slate-500 text-center mt-10">Starting the demo blockchain in your browser…</p>
        ) : !ctx ? (
          <ConnectPanel busy={busy} connect={connect} localAccount={localAccount} setLocalAccount={setLocalAccount} />
        ) : !state ? (
          <p className="text-slate-500">Loading…</p>
        ) : tab === "properties" ? (
          <Properties {...page} openInsights={() => setTab("insights")} />
        ) : tab === "portfolio" ? (
          <Portfolio {...page} />
        ) : tab === "market" ? (
          <Marketplace {...page} />
        ) : tab === "admin" && state.isAdmin ? (
          <Admin {...page} />
        ) : null}
      </main>

      <footer className="max-w-6xl mx-auto px-4 pb-8 pt-2 text-xs text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
        <span>MAK Platform · testnet demo, not an offer to sell securities</span>
        <span>
          Where this started:{" "}
          <a
            className="underline hover:text-slate-600"
            href="https://delawarebusinesstimes.com/news/local-property-on-block-chain/"
            target="_blank"
            rel="noopener noreferrer"
          >
            a local property recorded on a blockchain (Delaware Business Times)
          </a>
        </span>
      </footer>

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
    <div className="max-w-3xl mx-auto mt-6 space-y-6">
      <div className="card border-emerald-300">
        <h2 className="font-semibold text-lg mb-1">Try it in your browser</h2>
        <p className="text-sm text-slate-500 mb-4">
          Runs the platform's real smart contracts on a test blockchain inside this page, with demo properties
          already listed. No wallet, no sign-up, no real money.
        </p>
        <label className="label">Act as</label>
        <select className="input mb-4" value={localAccount} onChange={(e) => setLocalAccount(Number(e.target.value))}>
          {DEMO_ACCOUNTS.map((name, i) => (
            <option key={i} value={i}>{name}</option>
          ))}
        </select>
        <button className="btn-primary w-full" disabled={busy} onClick={() => connect("sandbox")}>
          <Play size={16} /> Start demo
        </button>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-semibold">For developers: local node or browser wallet</summary>
        <div className="grid md:grid-cols-2 gap-6 mt-4">
          <div>
            <h3 className="font-medium mb-1">Local node</h3>
            <p className="text-sm text-slate-500 mb-3">
              Uses <code>npx hardhat node</code> on your computer after <code>npm run deploy:local</code> and{" "}
              <code>npm run seed:local</code>.
            </p>
            <button className="btn-secondary w-full" disabled={busy} onClick={() => connect("local")}>
              Connect to local node
            </button>
          </div>
          <div>
            <h3 className="font-medium mb-1">Browser wallet</h3>
            <p className="text-sm text-slate-500 mb-3">
              Connect MetaMask on a network where the platform is deployed (Sepolia testnet or your local node).
            </p>
            <button className="btn-secondary w-full" disabled={busy} onClick={() => connect("wallet")}>
              <Wallet size={16} /> Connect wallet
            </button>
          </div>
        </div>
      </details>
      <p className="text-xs text-slate-400 text-center">
        Testnet software for demonstration only. It has not been audited and is not an offer to sell securities.
      </p>
    </div>
  );
}
