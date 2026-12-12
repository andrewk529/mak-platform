// POST /api/simulate-rent { propertyId } -> the platform operator deposits a small rent
// payment so demo visitors can see income arrive and claim it.
import { parseEther } from "ethers";
import { operator, revenueContract, tokenContract, rateLimited, clientIp, send } from "./_demo.js";

const RENT = parseEther(process.env.DEMO_RENT_ETH || "0.002");

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  const id = Number(req.body?.propertyId);
  if (!Number.isInteger(id) || id < 1) return send(res, 400, { error: "Invalid property" });
  if (rateLimited(`rent-ip:${clientIp(req)}`, 30_000) || rateLimited(`rent-prop:${id}`, 15_000)) {
    return send(res, 429, { error: "Rent was just paid. Try again in a few seconds." });
  }

  try {
    const wallet = operator();
    const token = tokenContract(wallet);
    if ((await token["totalSupply(uint256)"](id)) === 0n) {
      return send(res, 400, { error: "Nobody owns shares in this property yet." });
    }
    const tx = await revenueContract(wallet).depositRevenue(id, { value: RENT });
    await tx.wait();
    return send(res, 200, { txHash: tx.hash, amount: RENT.toString() });
  } catch (e) {
    return send(res, 500, { error: e.shortMessage || e.message });
  }
}
