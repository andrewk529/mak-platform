const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { deployCore, deployWithProperty } = require("./fixture");

const eth = (v) => ethers.parseEther(v);

describe("PropertyToken", function () {
  it("creates properties with increasing ids", async function () {
    const { token } = await loadFixture(deployCore);
    await expect(token.createProperty("A", "Dover, DE", "", 100, eth("1")))
      .to.emit(token, "PropertyCreated")
      .withArgs(1, "A", 100, eth("1"));
    await token.createProperty("B", "Newark, DE", "", 50, 0);
    expect(await token.propertyCount()).to.equal(2);
    const p = await token.getProperty(2);
    expect(p.name).to.equal("B");
    expect(p.maxShares).to.equal(50);
  });

  it("rejects zero shares, unknown ids and non-admins", async function () {
    const { token, alice } = await loadFixture(deployCore);
    await expect(token.createProperty("A", "", "", 0, 0)).to.be.revertedWithCustomError(token, "InvalidShares");
    await expect(token.getProperty(9)).to.be.revertedWithCustomError(token, "PropertyNotFound");
    await expect(token.connect(alice).createProperty("A", "", "", 1, 0)).to.be.revertedWithCustomError(
      token,
      "AccessControlUnauthorizedAccount",
    );
  });

  it("only lets the minter mint, and never past max shares", async function () {
    const { token, admin, alice } = await loadFixture(deployCore);
    await token.createProperty("A", "", "", 10, 0);
    await expect(token.mint(alice.address, 1, 1)).to.be.revertedWithCustomError(token, "AccessControlUnauthorizedAccount");
    await token.grantRole(await token.MINTER_ROLE(), admin.address);
    await token.mint(alice.address, 1, 10);
    expect(await token.sharesAvailable(1)).to.equal(0);
    await expect(token.mint(alice.address, 1, 1)).to.be.revertedWithCustomError(token, "ExceedsMaxShares");
  });

  it("returns per-property metadata URI", async function () {
    const { token } = await loadFixture(deployCore);
    await token.createProperty("A", "", "ipfs://abc", 10, 0);
    expect(await token.uri(1)).to.equal("ipfs://abc");
  });
});

describe("PropertyMarketplace - primary offering", function () {
  it("mints shares to the buyer and pays the treasury", async function () {
    const { token, market, treasury, alice, price } = await loadFixture(deployWithProperty);
    const tx = market.connect(alice).buyShares(1, 100, { value: price * 100n });
    await expect(tx).to.emit(market, "SharesPurchased").withArgs(1, alice.address, 100, price * 100n);
    await expect(tx).to.changeEtherBalance(treasury, price * 100n);
    expect(await token.balanceOf(alice.address, 1)).to.equal(100);
    expect(await token.sharesAvailable(1)).to.equal(900);
  });

  it("requires exact payment, an open offering and available shares", async function () {
    const { market, alice, price } = await loadFixture(deployWithProperty);
    await expect(market.connect(alice).buyShares(1, 10, { value: price })).to.be.revertedWithCustomError(
      market,
      "WrongPayment",
    );
    await expect(market.connect(alice).buyShares(2, 1, { value: price })).to.be.revertedWithCustomError(
      market,
      "OfferingNotOpen",
    );
    await expect(market.connect(alice).buyShares(1, 1001, { value: price * 1001n })).to.be.reverted;
    await market.closeOffering(1);
    await expect(market.connect(alice).buyShares(1, 1, { value: price })).to.be.revertedWithCustomError(
      market,
      "OfferingNotOpen",
    );
  });

  it("can be paused by the admin", async function () {
    const { market, alice, price } = await loadFixture(deployWithProperty);
    await market.pause();
    await expect(market.connect(alice).buyShares(1, 1, { value: price })).to.be.revertedWithCustomError(
      market,
      "EnforcedPause",
    );
    await market.unpause();
    await market.connect(alice).buyShares(1, 1, { value: price });
  });
});

describe("PropertyMarketplace - secondary listings", function () {
  async function withHolder() {
    const ctx = await deployWithProperty();
    await ctx.market.connect(ctx.alice).buyShares(1, 200, { value: ctx.price * 200n });
    await ctx.token.connect(ctx.alice).setApprovalForAll(await ctx.market.getAddress(), true);
    return ctx;
  }

  it("transfers shares buyer-side and pays seller minus fee", async function () {
    const { token, market, treasury, alice, bob } = await loadFixture(withHolder);
    const ask = eth("0.02");
    await market.connect(alice).list(1, 50, ask);
    const cost = ask * 20n;
    const fee = (cost * 50n) / 10000n;
    await expect(market.connect(bob).buyListing(1, 20, { value: cost })).to.changeEtherBalances(
      [alice, treasury],
      [cost - fee, fee],
    );
    expect(await token.balanceOf(bob.address, 1)).to.equal(20);
    expect(await token.balanceOf(alice.address, 1)).to.equal(180);
    expect((await market.listings(1)).remaining).to.equal(30);
  });

  it("closes the listing when fully filled and blocks further buys", async function () {
    const { market, alice, bob } = await loadFixture(withHolder);
    await market.connect(alice).list(1, 10, eth("0.02"));
    await market.connect(bob).buyListing(1, 10, { value: eth("0.2") });
    expect((await market.listings(1)).active).to.equal(false);
    await expect(market.connect(bob).buyListing(1, 1, { value: eth("0.02") })).to.be.revertedWithCustomError(
      market,
      "ListingInactive",
    );
  });

  it("validates listings: balance, approval, ownership on cancel", async function () {
    const { token, market, alice, bob } = await loadFixture(withHolder);
    await expect(market.connect(alice).list(1, 500, eth("1"))).to.be.revertedWithCustomError(
      market,
      "InsufficientShares",
    );
    await expect(market.connect(bob).list(1, 1, eth("1"))).to.be.revertedWithCustomError(market, "InsufficientShares");
    await token.connect(alice).setApprovalForAll(await market.getAddress(), false);
    await expect(market.connect(alice).list(1, 1, eth("1"))).to.be.revertedWithCustomError(market, "NotApproved");
    await token.connect(alice).setApprovalForAll(await market.getAddress(), true);
    await market.connect(alice).list(1, 1, eth("1"));
    await expect(market.connect(bob).cancelListing(1)).to.be.revertedWithCustomError(market, "NotSeller");
    await market.connect(alice).cancelListing(1);
    await expect(market.connect(bob).buyListing(1, 1, { value: eth("1") })).to.be.revertedWithCustomError(
      market,
      "ListingInactive",
    );
  });

  it("fails safely if the seller moved the shares after listing", async function () {
    const { token, market, alice, bob, carol } = await loadFixture(withHolder);
    await market.connect(alice).list(1, 200, eth("0.02"));
    await token.connect(alice).safeTransferFrom(alice.address, carol.address, 1, 200, "0x");
    await expect(market.connect(bob).buyListing(1, 10, { value: eth("0.2") })).to.be.reverted;
  });

  it("caps the fee at 10%", async function () {
    const { market } = await loadFixture(withHolder);
    await expect(market.setFee(1001)).to.be.revertedWithCustomError(market, "FeeTooHigh");
    await market.setFee(100);
    expect(await market.feeBps()).to.equal(100);
  });
});

describe("RevenueDistribution", function () {
  async function withHolders() {
    const ctx = await deployWithProperty();
    await ctx.market.connect(ctx.alice).buyShares(1, 300, { value: ctx.price * 300n });
    await ctx.market.connect(ctx.bob).buyShares(1, 100, { value: ctx.price * 100n });
    return ctx;
  }

  it("splits rent pro rata and pays on claim", async function () {
    const { revenue, alice, bob } = await loadFixture(withHolders);
    await revenue.depositRevenue(1, { value: eth("4") }); // 400 shares outstanding
    expect(await revenue.claimable(1, alice.address)).to.equal(eth("3"));
    expect(await revenue.claimable(1, bob.address)).to.equal(eth("1"));
    await expect(revenue.connect(alice).claim(1)).to.changeEtherBalance(alice, eth("3"));
    expect(await revenue.claimable(1, alice.address)).to.equal(0);
    await expect(revenue.connect(alice).claim(1)).to.be.revertedWithCustomError(revenue, "NothingToClaim");
  });

  it("does not give a new buyer income earned before they bought", async function () {
    const { revenue, market, alice, carol, price } = await loadFixture(withHolders);
    await revenue.depositRevenue(1, { value: eth("4") });
    await market.connect(carol).buyShares(1, 400, { value: price * 400n });
    expect(await revenue.claimable(1, carol.address)).to.equal(0);
    await revenue.depositRevenue(1, { value: eth("8") }); // 800 shares now
    expect(await revenue.claimable(1, carol.address)).to.equal(eth("4"));
    expect(await revenue.claimable(1, alice.address)).to.equal(eth("6")); // 3 + 3
  });

  it("lets a seller keep income earned before a transfer", async function () {
    const { token, revenue, alice, bob, carol } = await loadFixture(withHolders);
    await revenue.depositRevenue(1, { value: eth("4") });
    await token.connect(alice).safeTransferFrom(alice.address, carol.address, 1, 300, "0x");
    expect(await revenue.claimable(1, alice.address)).to.equal(eth("3"));
    expect(await revenue.claimable(1, carol.address)).to.equal(0);
    await revenue.depositRevenue(1, { value: eth("4") });
    expect(await revenue.claimable(1, alice.address)).to.equal(eth("3"));
    expect(await revenue.claimable(1, carol.address)).to.equal(eth("3"));
    expect(await revenue.claimable(1, bob.address)).to.equal(eth("2"));
    await revenue.connect(alice).claim(1); // can claim with zero shares left
  });

  it("pays out no more than was deposited", async function () {
    const { revenue, alice, bob } = await loadFixture(withHolders);
    await revenue.depositRevenue(1, { value: 1000n }); // odd amount -> rounding dust
    await revenue.connect(alice).claim(1);
    await revenue.connect(bob).claim(1);
    expect(await ethers.provider.getBalance(await revenue.getAddress())).to.be.gte(0);
    expect(await ethers.provider.getBalance(await revenue.getAddress())).to.be.lt(400);
  });

  it("guards deposits and the transfer hook", async function () {
    const { revenue, token, alice } = await loadFixture(deployWithProperty);
    await expect(revenue.depositRevenue(1, { value: eth("1") })).to.be.revertedWithCustomError(
      revenue,
      "NoShareholders",
    );
    await expect(revenue.depositRevenue(1)).to.be.revertedWithCustomError(revenue, "NothingToDistribute");
    await expect(revenue.connect(alice).depositRevenue(1, { value: 1 })).to.be.revertedWithCustomError(
      revenue,
      "AccessControlUnauthorizedAccount",
    );
    await expect(revenue.beforeBalanceChange(alice.address, alice.address, [1])).to.be.revertedWithCustomError(
      revenue,
      "OnlyToken",
    );
    expect(await revenue.token()).to.equal(await token.getAddress());
  });
});
