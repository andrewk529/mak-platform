# Putting the demo online for investors

Goal: a link like `https://demo.makrealty.com` where an investor clicks **Start demo**, gets a
free test wallet funded automatically, buys shares, triggers a rent payment and claims it.
No MetaMask, no real money. Total cost: $0.

Allow about 30-45 minutes the first time.

## 1. Create a test-only wallet (5 min)

Never use a wallet that holds real money. Create a new one just for the demo:

```bash
node -e "const w=require('ethers').Wallet.createRandom(); console.log('Address:', w.address); console.log('Key:', w.privateKey)"
```

Save both lines somewhere private (a password manager). The key goes into `.env` and Vercel only,
never into git or email.

## 2. Get a free Sepolia connection (5 min)

Sign up at https://www.alchemy.com (free plan), create an app on **Ethereum > Sepolia**, and copy its
HTTPS URL. It looks like `https://eth-sepolia.g.alchemy.com/v2/abc123...`.

## 3. Get free test ETH (5-10 min)

Paste the wallet address from step 1 into a Sepolia faucet, for example the Alchemy or Google Cloud
Sepolia faucets. Aim for at least **0.5 Sepolia ETH**: each guest receives 0.01, so 0.5 covers about
40 visitors. Some faucets ask for a small mainnet balance or a free account; if one refuses, try another.

## 4. Deploy and seed the contracts (5 min)

In the repo folder, create `.env` (it is git-ignored):

```
SEPOLIA_RPC_URL=<your Alchemy URL>
PRIVATE_KEY=<key from step 1>
```

Then:

```bash
npm install
npm run deploy:sepolia
npm run seed:sepolia
```

This adds the Sepolia addresses to `web/src/contracts/deployment.json`. Commit and push that file:

```bash
git add web/src/contracts/deployment.json
git commit -m "Add Sepolia deployment"
git push
```

## 5. Host the web app on Vercel (10 min)

1. Sign in at https://vercel.com with GitHub and click **Add New > Project**.
2. Import `andrewk529/mak-platform`. Set **Root Directory** to `web`. Vercel detects Vite.
3. Under **Environment Variables**, add:

| Name | Value |
|---|---|
| `DEMO_RPC_URL` | your Alchemy Sepolia URL |
| `DEMO_OPERATOR_KEY` | key from step 1 |
| `VITE_GUEST_RPC_URL` | your Alchemy Sepolia URL (or leave unset to use a public RPC) |

4. Click **Deploy**. You get a URL like `mak-platform.vercel.app`.
5. Optional: **Settings > Domains** to use `demo.makrealty.com`.

## 6. Try it as an investor would

Open the link in a private window, click **Start demo**, buy shares, go to **My Portfolio**, click
**Pay rent**, then **Claim**.

## Keeping it running

- **Faucet balance:** when the operator wallet gets low, visitors see "The demo faucet is empty".
  Top it up from a faucet. Check the balance with `npx hardhat run scripts/check-balance.js --network sepolia`
  or on https://sepolia.etherscan.io.
- **Optional settings** (Vercel env vars): `DEMO_DRIP_ETH` (default 0.01), `DEMO_RENT_ETH` (default 0.002),
  `DEMO_MIN_RESERVE_ETH` (default 0.05).
- **Reset:** run `deploy:sepolia` and `seed:sepolia` again, commit the deployment file, and Vercel redeploys.
- **Security:** the operator key only controls test ETH and the demo contracts. Still keep it out of git,
  and never reuse it for anything real.

## For the pitch

The demo shows the mechanics, not a live offering. Keep the on-screen disclaimer, and don't present it as
shares people can buy. Talk to a securities attorney before raising money or marketing any real offering.
