# Root (contracts) package: dependency assessment and remediation proposal (27 Dec 2026)

**Assessment only.** No dependency, compiler version, contract source or deployed contract was changed. Figures come
from `npm audit` on `main`'s lockfile (1568cc9; the root package is unchanged on this branch) and a scratch,
lockfile-only trial that was not committed.

## Summary

* `npm audit`: 49 package entries (0 critical, 7 high, 12 moderate, 30 low). Deduplicated: **29 distinct advisories**,
  as most packages are listed only because something below them is affected.
* **Nothing reaches the deployed contracts.** The contracts in `contracts/` import only `@openzeppelin/contracts`
  5.6.1 (AccessControl, ReentrancyGuard, Pausable, ERC1155, ERC1155Supply), which has no open advisory. They compile
  with solc 0.8.24 (native compiler, optimizer 200, `cancun`). No contract imports Chainlink. `archive/` is not
  compiled (Hardhat builds `contracts/` only).
* **14 of the 29 advisories (all the OpenZeppelin ones) exist only because of one unused package**, `@chainlink/contracts@0.8.0`. It installs its own
  OpenZeppelin 4.3.3, 4.7.3 (upgradeable) and 3.4.2, plus ethers 5, `@eth-optimism/*`, `elliptic` and an older `ws`.
  None of it is imported, deployed or executed.
* **Signing and keys:** the deployer key is read from `PRIVATE_KEY`/`DEPLOYER_PK` (format-checked in
  `hardhat.config.js`) and used through Hardhat's ethers 6 signer, which signs with `@noble/curves`, not `elliptic`.
  Networks use HTTPS RPC, not WebSockets, so the `ws` advisories are not on this path. In CI the key exists only in the
  manual `deploy.yml` (environment `testnet`).
* Everything else is development, test or CI tooling, with no attacker-controlled input in normal use.

## Findings by underlying advisory

Exposure: **P** = production dependency tree, but unused (Chainlink), **C** = compilation, **T** = tests/coverage,
**G** = gas reporting, **D** = deployment tooling.

| Advisory | Severity | Package (installed) | Comes in via | Exposure | Exploitable here? | Fixed in | Affects deployed contracts? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GHSA-4g63-c64m-25w9 SignatureChecker revert | high | @openzeppelin/contracts 4.3.3 | @chainlink/contracts (direct, unused) | P | No: not compiled | 4.7.1 | No |
| GHSA-xrc4-737v-9q75 Governor quorum | high | same | same | P | No | 4.7.2 | No |
| GHSA-qh9x-gcfh-pcrw ERC165Checker revert | high | same | same | P | No | 4.7.1 | No |
| GHSA-4h98-2769-gh6h ECDSA malleability | high | same | same | P | No | 4.7.3 | No |
| GHSA-88g8-f5mf-f5rj improper initialization | high | same | same | P | No | 4.4.1 | No |
| GHSA-93hq-5wgc-jc82 GovernorCompatibilityBravo calldata | high | OZ 4.3.3 and upgradeable 4.7.3 | same | P | No | 4.8.3 | No |
| GHSA-m6w8-fq7v-ph4m, GHSA-9c22-pwxw-p6hx, GHSA-7grf-83vw-6f5x, GHSA-g4vp-m682-qqmp, GHSA-mx2q-35m2-x2rh, GHSA-5h3x-9wvq-w4m2 | moderate | OZ 4.3.3 (some also upgradeable 4.7.3) | same | P | No | 4.4.1–4.9.3 | No |
| GHSA-wprv-93r4-jj2p MerkleProof multiproof; GHSA-9vx6-7xxf-x967 Base64 | moderate | upgradeable 4.7.3 | same | P | No | 4.9.2 / 4.9.6 | No |
| GHSA-848j-6mx2-7j84 elliptic risky primitive | low | elliptic 6.6.1 | Chainlink → ethers 5; hardhat-gas-reporter → ethers 5; hardhat-network-helpers → secp256k1 | P (unused), G, T | No: production signing uses ethers 6 and `@noble/curves` | none yet | No |
| GHSA-37g9-w4hg-h9qr, GHSA-96hv-2xvq-fx4p, GHSA-58qx-3vcg-4xpx ws DoS and memory disclosure | high / high / moderate | ws 8.21.0 (root ethers 6.17.0, dev); ws 8.18.0 (ethers 5 under Chainlink and gas reporter) | ethers | D, G | Low: a malicious WebSocket server would be needed; Hardhat uses HTTPS RPC | 8.23.0 | No |
| GHSA-5c6j-r48x-rmvq RCE; GHSA-qj8w-gfj5-8c6v CPU DoS; GHSA-m5mm-p8h7-m29v XSS | high / moderate / low | serialize-javascript 6.0.2 | mocha (hardhat, solidity-coverage, eth-gas-reporter) | T | Low: needs attacker-controlled objects serialised by mocha (parallel mode, not used here) | 7.1.3 | No |
| GHSA-ph9p-34f9-6g65 path traversal; GHSA-52f5-9888-hmc6 symlink write | high / low | tmp 0.0.33 | hardhat → solc (JS wrapper) | C | Low: needs attacker-controlled prefix or a planted symlink in the temp directory; Hardhat normally uses the native compiler | 0.2.6 | No |
| GHSA-378v-28hj-76wf infinite loop | moderate | bn.js (old 4.x) | solidity-coverage → web3-utils | T | Low | 4.12.3 | No |
| GHSA-3g3m-2fjr-6pw4 | moderate | glob | mocha | T | Low | 13.0.7 | No |
| GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | moderate | minimatch | mocha, @openzeppelin/upgrades-core | T, D | Low: patterns come from the project's own config | above 11.0.7 | No |
| GHSA-73rr-hh4g-fpgx | low | diff | mocha | T | Low | 8.0.3 | No |
| GHSA-pxg6-pf52-xh8x | low | cookie | hardhat → @sentry/node (telemetry) | C | No | 0.7.0 | No |

Priority areas from the authorization:

| Area | Finding |
| --- | --- |
| Signing operations, private keys, transaction construction | Not affected: ethers 6 with `@noble/curves`; `ws` and `elliptic` issues sit in unused or test-only trees |
| Smart-contract deployment | `deploy.yml` (manual) uses Hardhat and ethers 6 over HTTPS; the root ethers patch (below) removes the `ws` advisory from this tree |
| Contract compilation | Only `tmp` (low practical risk) via the solc JS wrapper; output unaffected |
| Runtime execution | Deployed bytecode depends only on OpenZeppelin 5.6.1 and solc 0.8.24: no advisories |
| CI infrastructure | Mocha's serialize-javascript and tmp run in CI with no untrusted input; pull-request CI uses no secrets |

## Remediation proposal (awaiting approval)

| Step | Change | Effect (scratch trial) | Risk and verification |
| --- | --- | --- | --- |
| R1 | Remove the unused `@chainlink/contracts` from `dependencies` (update the README and DEPLOYMENT_GUIDE mentions) | 49 → 44 entries; high 7 → 4; all 14 OpenZeppelin advisories gone (29 → 15 distinct advisories); 8 lockfile entries removed, none added. Remaining OpenZeppelin: 5.6.1 only | Very low: nothing imports it. CI's "demo contracts match the compiled contracts" check confirms the bytecode is unchanged; Hardhat tests and coverage must pass |
| R2 | Root `ethers` `^6.9.0` → `^6.18.0` (devDependency) | High 4 → 3; lockfile changes only ethers and ws | Low: same major, same change already verified in `web/` |
| R3 | Same-major `overrides` for the test toolchain: `ws` ^8.23.1 under eth-gas-reporter's ethers 5 | Clears the remaining `ws` advisories | Low to moderate: verify gas reporter output |
| R4 | Cross-version overrides: serialize-javascript ≥7.1.3, tmp ≥0.2.6, minimatch, glob, diff, bn.js | Would clear most of the rest | Moderate: crosses major versions of transitive packages; full test, coverage and compile in CI needed. Each override documented and removed when Hardhat updates |
| R5 | Hardhat 3 / hardhat-toolbox 7 migration | The tooling's own fix path for the remaining advisories | High effort (configuration and plugin rewrite); separate proposal later. Not recommended now |

Recommended now: R1 and R2 together (one commit, one CI run, about 1 job-minute). Then R3. R4 only with test evidence;
R5 deferred. All are $0.
