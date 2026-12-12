const { ethers } = require("hardhat");

/** Deploys and wires the three core contracts exactly as scripts/deploy.js does. */
async function deployCore() {
  const [admin, treasury, alice, bob, carol] = await ethers.getSigners();

  const token = await ethers.deployContract("PropertyToken", ["", admin.address]);
  const revenue = await ethers.deployContract("RevenueDistribution", [await token.getAddress(), admin.address]);
  const market = await ethers.deployContract("PropertyMarketplace", [
    await token.getAddress(),
    treasury.address,
    admin.address,
  ]);

  await token.setTransferHook(await revenue.getAddress());
  await token.grantRole(await token.MINTER_ROLE(), await market.getAddress());

  return { token, revenue, market, admin, treasury, alice, bob, carol };
}

/** Same as deployCore, plus one property (id 1) with an open offering. */
async function deployWithProperty() {
  const ctx = await deployCore();
  const price = ethers.parseEther("0.01");
  await ctx.token.createProperty("123 Main St", "Wilmington, DE", "ipfs://demo", 1000, ethers.parseEther("10"));
  await ctx.market.openOffering(1, price);
  return { ...ctx, price };
}

module.exports = { deployCore, deployWithProperty };
