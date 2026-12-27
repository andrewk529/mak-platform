# Web app dependency review and remediation (27 Dec 2026)

Branch `fix/public-platform-security`, from `main` 1568cc9. Scope authorized by the owner: the three critical and two
high-severity findings in `web/` (Vite, Vitest, Tinypool, ethers, ws), compatible patches only, Pages permission review.
Nothing merged or deployed; no workflow or permission changed.

## Findings

| # | Package (installed) | Severity | Advisories | Direct / transitive | Exposure | Exploitable here? | Patched version | Action |
|---|---|---|---|---|---|---|---|---|
| 1 | vite 5.4.21 | critical | GHSA-p4f5-76q4-ffq7 (dev server RCE when network-exposed, fixed 6.4.6); also GHSA-rq7h-c2jc-7f22, GHSA-fx2h-pf6j-xcff, GHSA-4w7w-66w2-5vf9, GHSA-9jrq-w75r-8gcw, and launch-editor GHSA-587h-7wmj-h5pm (high, Windows), GHSA-r825-w8mm-5pxw, GHSA-698v-4r3x-3vcv, GHSA-v6wh-96g9-6wx3; esbuild GHSA-67mh-4wv8-2f99 via vite | direct, devDependency | Development only. Not in the published site (static `dist/`) | Low. The dev server binds localhost (`vite.config.js` sets no `server.host`, `npm run dev` has no `--host`). Risk arises only if someone runs `vite --host` or opens a malicious page while the dev server runs (esbuild) | 6.4.6 (no fix on 5.x) | **Proposal only** (major version) |
| 2 | vitest 3.2.7 | critical (via tinypool) | GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8 (@vitest/mocker, moderate) | direct, devDependency | Development and CI only | Low. Tests use no module mocks; the mock registration issues need a reachable test server | 4.1.12 (needs Vite 6+) | **Proposal only** (major version) |
| 3 | tinypool 1.1.1 | critical | GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr (prototype pollution gadget to RCE) | transitive via vitest | Development and CI only | Low. Needs a separate prototype-pollution bug inside the test process; Vitest 4 no longer uses tinypool | removed by vitest 4.1.12 | **Proposal only** |
| 4 | ws 8.21.0 | high | GHSA-37g9-w4hg-h9qr (memory exhaustion via unbounded pong replies) | transitive via ethers | Node only. Not in the browser bundle: ethers maps its ws provider to a browser shim, and no ws code appears in `dist/` | None in the published site; the app never uses `WebSocketProvider` | 8.23.0 (ethers 6.18.0 ships 8.23.1) | **Fixed** |
| 5 | ethers 6.17.0 | high (via ws only) | none of its own; inherits #4 | direct, production dependency | Bundled in the site, but the vulnerable part (ws) is not | None | 6.18.0 (minor, within `^6.17.0`) | **Fixed** |

## Applied on this branch

* `web/package.json`: `ethers` `^6.17.0` → `^6.18.0`. `web/package-lock.json`: only ethers 6.17.0 → 6.18.0 and
  ws 8.21.0 → 8.23.1 change.
* Local regression (Node 22.23.5): `npm ci` exit 0; `npm test` 6 passed, 0 failed (baseline before the change also 6);
  `npm run build` exit 0, bundle size unchanged (1,325,406 bytes).
* `npm audit` in `web/`: 7 findings → 5. The high findings are cleared; the remaining 3 critical and 2 moderate are
  development tooling (#1–#3).

## Proposal: Vite 6 and Vitest 4 migration (needs authorization)

The critical findings cannot be fixed on the current major versions: Vite has no patched 5.x release and the Vitest
fixes require Vitest 4, which requires Vite 6 or later. A trial in a scratch copy (not committed) kept the existing
lockfile and changed only these packages:

| Trial | Tests | Build | Audit |
|---|---|---|---|
| vite 6.4.6 only | 6/6 | ok | 3 left (vitest, @vitest/mocker, tinypool) |
| vite 6.4.6 + vitest 4.1.12 | 6/6 | ok | 0 |

Compatibility notes:

* `@vitejs/plugin-react` 4.7.0 already accepts Vite 6; Node 22 meets both tools' engines.
* npm 10.9.9 crashed resolving the new peer set (`Cannot read properties of null (reading 'edgesOut')`), so the
  trial used `--legacy-peer-deps`, which left one peer mismatch (picomatch 2.3.2 under fdir, which wants ^3 or ^4). A
  committed migration should resolve cleanly, without that flag, and be reviewed.
* The bundle grows slightly (1,325,406 → 1,334,134 bytes) and needs a visual check of the demo.
* Effort: under half a day. Cost: $0.

**Do not regenerate the lockfile or run `npm audit fix --force`.** A fresh lockfile moves `@ethereumjs/*` 10.1.3 →
10.2.0 and `@noble/*` 1.x → 2.x, and 3 of the 6 demo-chain tests then fail (`missing revert data`). CI is safe today
only because it installs from the lockfile with `npm ci`. Pinning the `@ethereumjs/*` ranges is a sensible follow-up.

## GitHub Pages workflow (`pages.yml`) review; nothing changed

* It needs `contents: write` because it force-pushes the built site to `gh-pages` with `GITHUB_TOKEN`. It cannot be
  reduced to `contents: read` without changing how the site is published.
* Option A (keeps the current mechanism): split into a `build` job with `contents: read` (install, test, build,
  upload artifact) and a `publish` job with `contents: write` that only downloads and pushes, and set
  `persist-credentials: false` on checkout. Today the write-capable token sits in `.git/config` while `npm ci` and the
  tests run third-party code.
* Option B (least privilege): publish with `actions/upload-pages-artifact` + `actions/deploy-pages`
  (`pages: write`, `id-token: write`, `contents: read`). Needs the repository's Pages source switched to "GitHub
  Actions" in settings, then the `gh-pages` branch is no longer written. Free on public repositories.
* Either option changes deployment permissions and needs separate authorization; verify with one `workflow_dispatch`
  run after approval.

## Remaining and out of scope

* `web/`: 3 critical, 2 moderate (development tooling, above).
* Repository root (Hardhat, contracts): 49 findings (7 high, 0 critical); 20 affect production dependencies (4 high:
  `@openzeppelin/contracts`, `@openzeppelin/contracts-upgradeable`, `@chainlink/contracts`, ethers/ws). Not part of
  this authorization. OpenZeppelin advisories need a contract-by-contract review before any upgrade, as they can
  change deployed bytecode.
