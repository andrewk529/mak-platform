// Shared helpers for the hosted demo's serverless functions (Vercel).
// Files starting with "_" are not exposed as endpoints.
import { createRequire } from "node:module";
import { JsonRpcProvider, Wallet, Contract, isAddress } from "ethers";

const require = createRequire(import.meta.url);
const deployments = require("../src/contracts/deployment.json");

export const CHAIN_ID = process.env.DEMO_CHAIN_ID || "11155111"; // Sepolia

export function operator() {
  const rpc = process.env.DEMO_RPC_URL;
  const key = process.env.DEMO_OPERATOR_KEY;
  if (!rpc || !key) throw new Error("Demo server is not configured (DEMO_RPC_URL / DEMO_OPERATOR_KEY).");
  const provider = new JsonRpcProvider(rpc);
  return new Wallet(key, provider);
}

export function revenueContract(signer) {
  const dep = deployments[CHAIN_ID];
  if (!dep) throw new Error(`No deployment for chain ${CHAIN_ID}.`);
  const c = dep.contracts.RevenueDistribution;
  return new Contract(c.address, c.abi, signer);
}

export function tokenContract(signer) {
  const c = deployments[CHAIN_ID].contracts.PropertyToken;
  return new Contract(c.address, c.abi, signer);
}

// Best-effort, per-instance rate limit. Good enough for test ETH.
const hits = new Map();
export function rateLimited(key, windowMs) {
  const now = Date.now();
  const last = hits.get(key) || 0;
  if (now - last < windowMs) return true;
  hits.set(key, now);
  return false;
}

export function clientIp(req) {
  return (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress || "unknown";
}

export function readAddress(req) {
  const address = req.body?.address;
  return typeof address === "string" && isAddress(address) ? address : null;
}

export function send(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}
