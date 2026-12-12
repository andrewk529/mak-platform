# MAK Platform - MVP

The MVP proves the core loop of fractional real estate ownership on a test blockchain:

1. **List** - an admin registers a property and splits it into shares.
2. **Buy** - investors buy shares in the primary offering; payment goes to the treasury.
3. **Earn** - the admin deposits rent; each holder can claim their pro-rata share.
4. **Trade** - holders list shares for resale; other investors buy them (0.5% platform fee).

Everything runs on a free local test blockchain. Nothing here uses real money.

> Testnet software for demonstration only. It has not been audited and is not an offer to sell securities.

## Run it locally (about 5 minutes)

Requires Node.js 20+.

```bash
npm install          # contracts
npm run web:install  # web app

# Terminal 1 - start the local test blockchain (leave it running)
npm run node

# Terminal 2 - deploy the contracts, add demo data, start the web app
npm run deploy:local
npm run seed:local
npm run web
```

Open http://localhost:5173, choose **Local demo**, pick an account and enter.

- **Platform admin** sees the Admin tab: add properties, open/close offerings, deposit rent.
- **Investor 1-4** each start with 10,000 test ETH: buy shares, claim rent, list and buy resales.

Restarting `npm run node` wipes the chain. Run `deploy:local` and `seed:local` again afterwards
(the local contract addresses stay the same, so the web app needs no changes).

## Tests

```bash
npm test             # 17 tests: shares, offerings, resale, rent distribution
npm run coverage
```

The revenue tests check the rules that matter most to investors: rent is split by ownership,
a buyer never collects rent earned before they bought, and a seller keeps rent earned before selling.

## Contracts (`contracts/`)

| Contract | Role |
|---|---|
| `PropertyToken` | ERC-1155. Each id is a property, each unit a share. Supply is capped per property. |
| `PropertyMarketplace` | Primary offering (mints shares on purchase) and secondary listings (seller keeps shares until sold). Pausable, fee capped at 10%. |
| `RevenueDistribution` | Rent in ETH split pro rata. The token notifies it before every transfer so earnings settle correctly. |

## Online demo for investors

See [DEMO_HOSTING.md](DEMO_HOSTING.md): a hosted link with a **Start demo** button that gives each visitor a
funded test wallet, so investors need no crypto wallet.

## Deploying to Sepolia (public testnet)

Free, but needs three things in a local `.env` (never commit it):

```
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/<your key>   # free Alchemy or Infura account
PRIVATE_KEY=0x<64 hex chars>                                       # a NEW wallet used only for testing
ETHERSCAN_API_KEY=<optional, for verifying contracts>
```

Fund that wallet with Sepolia test ETH from a faucet, then:

```bash
npm run deploy:sepolia
```

The script adds the Sepolia addresses to `web/src/contracts/deployment.json`. Rebuild the web app and
connect with MetaMask on Sepolia. The **Deploy Contracts (Sepolia testnet)** GitHub Action does the same
on demand once `DEPLOYER_PRIVATE_KEY` and `SEPOLIA_RPC_URL` are set as repository secrets.

## What changed from the earlier code

- Fixed the Hardhat config (an empty `forking` block stopped every command from running).
- Rewrote the three core contracts for OpenZeppelin v5 (`security/` imports moved to `utils/`,
  `_beforeTokenTransfer` replaced by `_update`) and Solidity 0.8.24, which OpenZeppelin v5.x requires.
- Fixed a revenue bug: the old contract let anyone who received shares claim all past rent again.
- Moved the old contracts, tests and scripts to `archive/` for reference. Governance and the price
  oracle are parked in `archive/v2-contracts/` for a later version.
- New web app in `web/` (Vite + React + ethers v6 + Tailwind). The mortgage calculator was rewritten
  because the original file in `src/` was cut off mid-file.
- CI now builds the web app; the deploy workflow is manual and targets Sepolia (Mumbai was shut down).
- Stopped tracking `.env` in git (it held placeholder values only).

## Before real money - not in this MVP

- Independent smart contract security audit.
- Securities counsel: fractional shares of income property are very likely securities, so offerings
  need an exemption (for example Reg D or Reg CF) or registration, plus KYC/AML and transfer limits.
- Legal structure linking each token to the property (typically an LLC or SPV per property).
- Stablecoin (USDC) payments instead of ETH, so rent and prices are not exposed to ETH swings.
- Off-chain property data and documents (IPFS or a database) behind `metadataURI`.
