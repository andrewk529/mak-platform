# Root dependency remediation R1 and R2, and CI token permissions (27 Dec 2026)

**Branch:** `fix/root-dependencies-r1-r2`, from `main` at `1568cc9`. **Authorized by:** owner instruction "MAK Portfolio —
Governance Reconciliation and Development Continuation" (27 Dec 2026), §7. **Not merged, not deployed.**

Proposal source: `docs/security/ROOT-DEPENDENCY-ASSESSMENT-2026-12.md` (on `fix/public-platform-security`), steps R1
and R2. R3 to R5 (wider overrides, Hardhat 3) remain unauthorized and were not done.

## Changes

| File | Change |
| --- | --- |
| `package.json` | R1: removed `@chainlink/contracts` from `dependencies`. R2: root `ethers` devDependency `^6.9.0` → `^6.18.0` |
| `package-lock.json` | Lockfile-only edit with npm 11 (`--package-lock-only`): 8 entries removed (`@chainlink/contracts` and its private copies of `@eth-optimism/*`, OpenZeppelin 4.7.3/0.7, ethers, `bufio`), **0 added**, 2 versions changed (`ethers` 6.17.0 → 6.18.0, `ws` 8.21.0 → 8.23.1). 52 other entries changed only their `"dev": true` flag, because they are now reachable from development tools only; no version or integrity hash changed |
| `README.md`, `contracts/README.md` | R1 documentation: Chainlink described as planned (no contract imports it; `PropertyOracle.sol` does not exist yet). The DEPLOYMENT_GUIDE mention is a Sepolia faucet link, unrelated to the package, and stays |
| `.github/workflows/ci.yml` | Explicit `permissions: contents: read` for the test-only workflow. `deploy.yml` and `pages.yml` unchanged |

Not changed: contract source, compiler version and settings (`hardhat.config.js`), deployed contracts, `web/`.

## Verification (sandbox, Node 22.23.5, solc 0.8.24)

**Reference check (before removal):** `@chainlink/contracts` appears only in `package.json` and `package-lock.json`.
No `.sol`, `.js`, `.ts` or config file imports or names it.

| Check | Before (`main` `1568cc9`) | After (this branch) |
| --- | --- | --- |
| `npm ci` from the lockfile | exit 0 | exit 0 |
| `hardhat compile` | 24 files, 3 deployable contracts | 24 files, 3 deployable contracts |
| Bytecode, deployed bytecode and ABI (SHA-256 of each) | see below | **identical for all 3** |
| `export-sandbox-contracts.js --check` (in-browser demo uses this bytecode) | matches | matches |
| `hardhat test --network hardhat` | 17 passing | 17 passing |
| `hardhat coverage` (statements / branches / functions / lines) | 96.67 / 65.74 / 92.86 / 96.15 | 96.67 / 65.74 / 92.86 / 96.15 |
| `npm audit` entries (low / moderate / high / critical) | 49 (30 / 12 / 7 / 0) | **44 (28 / 13 / 3 / 0)** |
| Distinct advisory sources | 33 | 15 |

Artifact hashes (same before and after): PropertyMarketplace `e73e5fd1…015e`, PropertyToken `4e112ceb…e163`,
RevenueDistribution `d53f157e…9d90`.

**Audit changes.** Removed: `@chainlink/contracts` (high), `@openzeppelin/contracts` and `-upgradeable` (high; the
flagged copies were the ones nested under Chainlink), `@eth-optimism/contracts` and `core-utils` (low). `ethers` high →
moderate. Remaining high: `ws` (via ethers 5 in `eth-gas-reporter`; R3), `tmp` (via `solc`) and `serialize-javascript`
(via `mocha`); the audit's own fixes for the last two are major-version changes (R4/R5), not authorized.

The assessment's estimate counted 29 → 15 distinct advisories; this record counts 33 → 15 using npm's advisory sources.
The final figure (15) agrees; the starting count differs only by counting method.

**Compiler note.** This workspace cannot reach `binaries.soliditylang.org`. The official solc 0.8.24 static Linux binary
was taken from the Solidity GitHub release and checked against the official build list (`ethereum/solc-bin`,
`linux-amd64/list.json`): SHA-256 `fb03a29a517452b9f12bcf459ef37d0a543765bb3bbc911e70a87d6a37c30d5f` matches. It was
placed in Hardhat's local compiler cache only; no project file refers to it.

**Remote CI.** The workflow runs on pull requests to `main`, so a draft pull request is opened to run it. The run result
is recorded in the pull request; the coverage report upload (`actions/upload-artifact`) uses the Actions runtime token,
not repository permissions, so `contents: read` should not affect it. The run confirms this.
