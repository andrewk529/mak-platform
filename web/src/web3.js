import { BrowserProvider, Contract, JsonRpcProvider, formatEther } from "ethers";
import deployments from "./contracts/deployment.json";

export const LOCAL_RPC = import.meta.env.VITE_LOCAL_RPC || "http://127.0.0.1:8545";
export const LOCAL_CHAIN_ID = 31337n;

/** Names for the well-known Hardhat dev accounts used in local demo mode. */
export const DEMO_ACCOUNTS = ["Platform admin", "Investor 1", "Investor 2", "Investor 3", "Investor 4"];

export function deploymentFor(chainId) {
  return deployments[chainId.toString()] || null;
}

function buildContracts(dep, runner) {
  const c = dep.contracts;
  return {
    token: new Contract(c.PropertyToken.address, c.PropertyToken.abi, runner),
    revenue: new Contract(c.RevenueDistribution.address, c.RevenueDistribution.abi, runner),
    market: new Contract(c.PropertyMarketplace.address, c.PropertyMarketplace.abi, runner),
  };
}

/** Local demo: talk straight to `npx hardhat node`, using its unlocked dev accounts. */
export async function connectLocal(accountIndex = 0) {
  const provider = new JsonRpcProvider(LOCAL_RPC);
  const { chainId } = await provider.getNetwork();
  const dep = deploymentFor(chainId);
  if (!dep) throw new Error(`No contracts deployed for chain ${chainId}. Run the deploy script first.`);
  const signer = await provider.getSigner(accountIndex);
  return { provider, signer, address: await signer.getAddress(), chainId, dep, ...buildContracts(dep, signer) };
}

/** In-browser demo: the chain runs inside this page (see src/sandbox), so no node or wallet is needed. */
export async function connectSandbox(sandbox, accountIndex = 0) {
  const { provider, wallets, dep, chainId } = sandbox;
  const signer = wallets[accountIndex];
  return { provider, signer, address: signer.address, chainId, dep, ...buildContracts(dep, signer) };
}

/** Browser wallet (MetaMask etc.), for Sepolia or a local node added to the wallet. */
export async function connectWallet() {
  if (!window.ethereum) throw new Error("No browser wallet found. Install MetaMask, or use Local demo mode.");
  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  const { chainId } = await provider.getNetwork();
  const dep = deploymentFor(chainId);
  if (!dep) throw new Error(`The platform is not deployed on chain ${chainId}. Switch your wallet's network.`);
  const signer = await provider.getSigner();
  return { provider, signer, address: await signer.getAddress(), chainId, dep, ...buildContracts(dep, signer) };
}

/** Reads everything the UI needs in one pass. */
export async function loadState(ctx) {
  const { token, revenue, market, address, provider } = ctx;
  const count = Number(await token.propertyCount());
  const properties = [];
  for (let id = 1; id <= count; id++) {
    const [p, supply, offering, balance, claimable, deposited] = await Promise.all([
      token.getProperty(id),
      token["totalSupply(uint256)"](id),
      market.offerings(id),
      token.balanceOf(address, id),
      revenue.claimable(id, address),
      revenue.totalDeposited(id),
    ]);
    properties.push({
      id,
      name: p.name,
      location: p.location,
      maxShares: p.maxShares,
      valuationWei: p.valuationWei,
      sold: supply,
      pricePerShare: offering.pricePerShare,
      offeringOpen: offering.open,
      balance,
      claimable,
      deposited,
    });
  }

  const listingCount = Number(await market.listingCount());
  const listings = [];
  for (let id = 1; id <= listingCount; id++) {
    const l = await market.listings(id);
    if (l.active) {
      listings.push({ id, seller: l.seller, propertyId: Number(l.propertyId), remaining: l.remaining, pricePerShare: l.pricePerShare });
    }
  }

  const [isAdmin, approved, ethBalance, feeBps] = await Promise.all([
    token.hasRole(await token.PROPERTY_ADMIN_ROLE(), address),
    token.isApprovedForAll(address, await market.getAddress()),
    provider.getBalance(address),
    market.feeBps(),
  ]);
  return { properties, listings, isAdmin, approved, ethBalance, feeBps };
}

/** Turns a reverted transaction into a readable message, decoding custom errors. */
export function explainError(e, ctx) {
  const data = e?.data || e?.info?.error?.data || e?.error?.data;
  if (data && ctx) {
    for (const c of [ctx.market, ctx.revenue, ctx.token]) {
      try {
        const parsed = c.interface.parseError(data);
        if (parsed) return `${parsed.name}${parsed.args.length ? ` (${parsed.args.join(", ")})` : ""}`;
      } catch {
        /* not this contract's error */
      }
    }
  }
  if (e?.code === "ACTION_REJECTED") return "Transaction cancelled in wallet.";
  return e?.shortMessage || e?.reason || e?.message || String(e);
}

export const fmtEth = (wei, digits = 4) => {
  const n = Number(formatEther(wei ?? 0n));
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
};

export const shortAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
