/**
 * Boots the public demo: an in-browser chain with the real contracts deployed
 * and the same demo data as scripts/seed.js.
 */
import { BrowserProvider, ContractFactory, Wallet, parseEther } from "ethers";
import { createSandboxChain, SANDBOX_CHAIN_ID } from "./chain.js";
import contracts from "../contracts/sandbox-contracts.json";
import demo from "./demo-data.json";

/** Hardhat's well-known public test keys. They hold no real funds anywhere. */
export const SANDBOX_KEYS = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
];

/** Deploys and seeds a fresh in-browser chain. Takes about a second. */
export async function bootSandbox() {
  const addresses = SANDBOX_KEYS.map((k) => new Wallet(k).address);
  const chain = await createSandboxChain({ accounts: addresses });
  // cacheTimeout -1: ethers normally reuses identical requests for 250 ms, which is
  // fine for a remote node but returns stale nonces from a chain this fast.
  const provider = new BrowserProvider(
    chain,
    { chainId: SANDBOX_CHAIN_ID, name: "in-browser demo" },
    { cacheTimeout: -1, pollingInterval: 1000, staticNetwork: true },
  );
  const wallets = SANDBOX_KEYS.map((k) => new Wallet(k, provider));
  const [admin] = wallets;

  const deploy = async (name, args) => {
    const { abi, bytecode } = contracts[name];
    const c = await new ContractFactory(abi, bytecode, admin).deploy(...args);
    await c.waitForDeployment();
    return c;
  };
  const token = await deploy("PropertyToken", ["", admin.address]);
  const revenue = await deploy("RevenueDistribution", [await token.getAddress(), admin.address]);
  const market = await deploy("PropertyMarketplace", [await token.getAddress(), admin.address, admin.address]);
  await (await token.setTransferHook(await revenue.getAddress())).wait();
  await (await token.grantRole(await token.MINTER_ROLE(), await market.getAddress())).wait();

  for (const p of demo.properties) {
    await (await token.createProperty(p.name, p.location, "", p.shares, parseEther(p.value))).wait();
    const id = await token.propertyCount();
    await (await market.openOffering(id, parseEther(p.price))).wait();
  }
  for (const b of demo.activity.buys) {
    const price = (await market.offerings(b.property)).pricePerShare;
    const m = market.connect(wallets[b.investor]);
    await (await m.buyShares(b.property, b.shares, { value: price * BigInt(b.shares) })).wait();
  }
  for (const r of demo.activity.rent) {
    await (await revenue.depositRevenue(r.property, { value: parseEther(r.eth) })).wait();
  }
  for (const l of demo.activity.listings) {
    const w = wallets[l.investor];
    await (await token.connect(w).setApprovalForAll(await market.getAddress(), true)).wait();
    await (await market.connect(w).list(l.property, l.shares, parseEther(l.price))).wait();
  }

  const dep = {
    network: "in-browser demo",
    admin: admin.address,
    treasury: admin.address,
    contracts: {
      PropertyToken: { address: await token.getAddress(), abi: contracts.PropertyToken.abi },
      RevenueDistribution: { address: await revenue.getAddress(), abi: contracts.RevenueDistribution.abi },
      PropertyMarketplace: { address: await market.getAddress(), abi: contracts.PropertyMarketplace.abi },
    },
  };
  return { provider, wallets, dep, chainId: BigInt(SANDBOX_CHAIN_ID) };
}

