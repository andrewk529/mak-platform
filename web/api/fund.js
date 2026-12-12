// POST /api/fund { address } -> sends a small amount of test ETH to a guest wallet.
import { parseEther } from "ethers";
import { operator, rateLimited, clientIp, readAddress, send } from "./_demo.js";

const DRIP = parseEther(process.env.DEMO_DRIP_ETH || "0.01");
const MIN_RESERVE = parseEther(process.env.DEMO_MIN_RESERVE_ETH || "0.05");

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  const address = readAddress(req);
  if (!address) return send(res, 400, { error: "Invalid address" });
  if (rateLimited(`ip:${clientIp(req)}`, 60_000) || rateLimited(`addr:${address}`, 60_000)) {
    return send(res, 429, { error: "Please wait a minute before requesting more test ETH." });
  }

  try {
    const wallet = operator();
    const [balance, reserve] = await Promise.all([
      wallet.provider.getBalance(address),
      wallet.provider.getBalance(wallet.address),
    ]);
    if (balance >= DRIP / 2n) return send(res, 200, { funded: false, reason: "Wallet already has test ETH." });
    if (reserve < DRIP + MIN_RESERVE) {
      return send(res, 503, { error: "The demo faucet is empty. Please try again later." });
    }
    const tx = await wallet.sendTransaction({ to: address, value: DRIP });
    return send(res, 200, { funded: true, txHash: tx.hash, amount: DRIP.toString() });
  } catch (e) {
    return send(res, 500, { error: e.shortMessage || e.message });
  }
}
