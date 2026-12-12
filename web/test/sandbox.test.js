/**
 * The in-browser demo chain runs the real contracts. These tests drive the
 * full core loop through the same code path the web app uses (web3.js).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { parseEther } from "ethers";
import { bootSandbox } from "../src/sandbox/index.js";
import { connectSandbox, loadState, explainError } from "../src/web3.js";

describe("in-browser demo chain", () => {
  let sb;
  beforeAll(async () => {
    sb = await bootSandbox();
  }, 60_000);

  it("deploys and seeds the demo data", async () => {
    const admin = await connectSandbox(sb, 0);
    const s = await loadState(admin);
    expect(s.properties).toHaveLength(3);
    expect(s.properties[0].location).toBe("Wilmington, DE");
    expect(s.properties[0].sold).toBe(200n);
    expect(s.isAdmin).toBe(true);
    expect(s.listings).toHaveLength(1);
    expect(s.listings[0].remaining).toBe(25n);
  });

  it("splits seeded rent pro rata (150 and 50 of 200 shares)", async () => {
    const i1 = await loadState(await connectSandbox(sb, 1));
    const i2 = await loadState(await connectSandbox(sb, 2));
    expect(i1.properties[0].claimable).toBe(parseEther("0.75"));
    expect(i2.properties[0].claimable).toBe(parseEther("0.25"));
    expect(i1.isAdmin).toBe(false);
  });

  it("runs buy -> rent -> claim -> resale", async () => {
    const admin = await connectSandbox(sb, 0);
    const i3 = await connectSandbox(sb, 3);
    const price = (await i3.market.offerings(2)).pricePerShare;
    await (await i3.market.buyShares(2, 100, { value: price * 100n })).wait();
    expect(await i3.token.balanceOf(i3.address, 2)).toBe(100n);

    await (await admin.revenue.depositRevenue(2, { value: parseEther("2") })).wait();
    const before = await i3.provider.getBalance(i3.address);
    await (await i3.revenue.claim(2)).wait();
    const after = await i3.provider.getBalance(i3.address);
    expect(after - before).toBeGreaterThan(parseEther("1.99")); // all rent: only holder; minus gas

    const i4 = await connectSandbox(sb, 4);
    const lst = (await loadState(i4)).listings[0];
    await (await i4.market.buyListing(lst.id, 10, { value: lst.pricePerShare * 10n })).wait();
    expect(await i4.token.balanceOf(i4.address, 1)).toBe(10n);
  });

  it("turns reverts into readable custom errors", async () => {
    const i3 = await connectSandbox(sb, 3);
    let msg = "";
    try {
      await i3.market.buyShares(1, 5, { value: 1n });
    } catch (e) {
      msg = explainError(e, i3);
    }
    expect(msg).toMatch(/^[A-Z][A-Za-z]+/);
    expect(msg).not.toMatch(/execution reverted$/);
  });

  it("blocks admin actions for investors", async () => {
    const i1 = await connectSandbox(sb, 1);
    let msg = "";
    try {
      await i1.token.createProperty("x", "y", "", 10, 1n);
    } catch (e) {
      msg = explainError(e, i1);
    }
    expect(msg).toMatch(/AccessControlUnauthorizedAccount/);
  });

  it("serves event logs for the contracts", async () => {
    const admin = await connectSandbox(sb, 0);
    const created = await admin.token.queryFilter(admin.token.filters.PropertyCreated());
    expect(created.map((e) => e.args.name)).toHaveLength(3);
  });
});
