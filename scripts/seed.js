/**
 * Seeds the local testnet with demo properties, open offerings, a few investors,
 * one secondary listing and a rent deposit, so the web app has something to show.
 *
 *   npx hardhat run scripts/seed.js --network localhost
 *
 * Run scripts/deploy.js first.
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

// Shared with the in-browser demo so both show the same fictional properties.
const DEMO = require("../web/src/sandbox/demo-data.json");
const PROPERTIES = DEMO.properties;

async function main() {
  const { ethers } = hre;
  const { chainId } = await ethers.provider.getNetwork();
  const file = path.join(__dirname, "..", "web", "src", "contracts", "deployment.json");
  const dep = JSON.parse(fs.readFileSync(file, "utf8"))[chainId.toString()];
  if (!dep) throw new Error(`No deployment for chain ${chainId}. Run scripts/deploy.js first.`);

  const [admin, investor1, investor2] = await ethers.getSigners();
  const at = (name) => ethers.getContractAt(name, dep.contracts[name].address);
  const token = await at("PropertyToken");
  const market = await at("PropertyMarketplace");
  const revenue = await at("RevenueDistribution");

  for (const p of PROPERTIES) {
    const tx = await token.createProperty(p.name, p.location, "", p.shares, ethers.parseEther(p.value));
    const receipt = await tx.wait();
    const id = token.interface.parseLog(receipt.logs.find((l) => l.address === dep.contracts.PropertyToken.address)).args.id;
    await (await market.openOffering(id, ethers.parseEther(p.price))).wait();
    console.log(`Property ${id}: ${p.name} - ${p.shares} shares @ ${p.price} ETH`);
  }

  const signers = await ethers.getSigners();
  for (const b of DEMO.activity.buys) {
    const price = (await market.offerings(b.property)).pricePerShare;
    await (await market.connect(signers[b.investor]).buyShares(b.property, b.shares, { value: price * BigInt(b.shares) })).wait();
  }
  for (const r of DEMO.activity.rent) {
    await (await revenue.depositRevenue(r.property, { value: ethers.parseEther(r.eth) })).wait();
  }
  for (const l of DEMO.activity.listings) {
    const w = signers[l.investor];
    await (await token.connect(w).setApprovalForAll(await market.getAddress(), true)).wait();
    await (await market.connect(w).list(l.property, l.shares, ethers.parseEther(l.price))).wait();
  }

  console.log(`Seeded. Investor 1: ${investor1.address}  Investor 2: ${investor2.address}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
