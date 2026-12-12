/**
 * Seeds the local testnet with demo properties, open offerings, a few investors,
 * one secondary listing and a rent deposit, so the web app has something to show.
 *
 *   npx hardhat run scripts/seed.js --network localhost
 *   npx hardhat run scripts/seed.js --network sepolia
 *
 * Run scripts/deploy.js first. On a public testnet there is only one signer
 * (the deployer), so it buys the starter shares itself. Prices are tiny so a
 * guest's faucet drip buys a meaningful stake.
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const PROPERTIES = [
  // Fictional demo properties - not real listings.
  // Values are in test ETH and scaled down so a 0.01 ETH faucet drip buys real stakes.
  { name: "Demo Rowhome - 100 Example St", location: "Wilmington, DE", shares: 1000, value: "0.3", price: "0.0003" },
  { name: "Demo Duplex - 200 Sample Ave", location: "Newark, DE", shares: 500, value: "0.25", price: "0.0005" },
  { name: "Demo Townhouse - 300 Test Ln", location: "Dover, DE", shares: 800, value: "0.2", price: "0.00025" },
];

async function main() {
  const { ethers } = hre;
  const { chainId } = await ethers.provider.getNetwork();
  const file = path.join(__dirname, "..", "web", "src", "contracts", "deployment.json");
  const dep = JSON.parse(fs.readFileSync(file, "utf8"))[chainId.toString()];
  if (!dep) throw new Error(`No deployment for chain ${chainId}. Run scripts/deploy.js first.`);

  const signers = await ethers.getSigners();
  const [admin] = signers;
  const investor1 = signers[1] || admin;
  const investor2 = signers[2] || admin;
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

  // Two investors buy into property 1, then rent is paid.
  const price1 = (await market.offerings(1)).pricePerShare;
  await (await market.connect(investor1).buyShares(1, 150, { value: price1 * 150n })).wait();
  await (await market.connect(investor2).buyShares(1, 50, { value: price1 * 50n })).wait();
  await (await revenue.depositRevenue(1, { value: ethers.parseEther("0.005") })).wait();

  // Investor 1 lists 25 shares on the secondary market.
  await (await token.connect(investor1).setApprovalForAll(await market.getAddress(), true)).wait();
  await (await market.connect(investor1).list(1, 25, ethers.parseEther("0.00035"))).wait();

  console.log(`Seeded. Investor 1: ${investor1.address}  Investor 2: ${investor2.address}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
