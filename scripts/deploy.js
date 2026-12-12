/**
 * Deploys the MVP core (PropertyToken, RevenueDistribution, PropertyMarketplace),
 * wires roles, and writes addresses + ABIs to web/src/contracts/deployment.json
 * so the web app can find them.
 *
 *   npx hardhat run scripts/deploy.js --network localhost
 *   npx hardhat run scripts/deploy.js --network sepolia
 *
 * Optional env: TREASURY_ADDRESS (defaults to the deployer).
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const { ethers, network } = hre;
  const [deployer] = await ethers.getSigners();
  const treasury = process.env.TREASURY_ADDRESS || deployer.address;
  console.log(`Deploying to ${network.name} as ${deployer.address}`);

  const token = await ethers.deployContract("PropertyToken", ["", deployer.address]);
  await token.waitForDeployment();
  const revenue = await ethers.deployContract("RevenueDistribution", [await token.getAddress(), deployer.address]);
  await revenue.waitForDeployment();
  const market = await ethers.deployContract("PropertyMarketplace", [
    await token.getAddress(),
    treasury,
    deployer.address,
  ]);
  await market.waitForDeployment();

  await (await token.setTransferHook(await revenue.getAddress())).wait();
  await (await token.grantRole(await token.MINTER_ROLE(), await market.getAddress())).wait();

  const { chainId } = await ethers.provider.getNetwork();
  const contracts = {};
  for (const [name, c] of Object.entries({
    PropertyToken: token,
    RevenueDistribution: revenue,
    PropertyMarketplace: market,
  })) {
    const artifact = await hre.artifacts.readArtifact(name);
    contracts[name] = { address: await c.getAddress(), abi: artifact.abi };
    console.log(`  ${name}: ${contracts[name].address}`);
  }

  const out = path.join(__dirname, "..", "web", "src", "contracts");
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, "deployment.json");
  const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  existing[chainId.toString()] = {
    network: network.name,
    deployedAt: new Date().toISOString(),
    admin: deployer.address,
    treasury,
    contracts,
  };
  fs.writeFileSync(file, JSON.stringify(existing, null, 2));
  console.log(`Wrote ${path.relative(process.cwd(), file)} (chain ${chainId})`);
  return contracts;
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}

module.exports = { main };
