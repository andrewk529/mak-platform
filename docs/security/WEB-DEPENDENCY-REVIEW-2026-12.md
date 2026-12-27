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

## Vite 6 and Vitest 4 upgrade (applied 27 Dec 2026, owner authorization)

* Versions confirmed before installing: Vite 6.4.6 and Vitest 4.1.12 are the newest releases on their lines and the
  smallest versions that clear every open web advisory (Vite fixed at 6.4.6; @vitest/mocker at 4.1.12; Vitest 4 no
  longer uses tinypool; Vite 6 uses esbuild 0.25, outside the esbuild advisory range).
* Installed with a targeted `npm install -D vite@6.4.6 vitest@4.1.12` (npm 11.21.3, because npm 10.9.9 crashes while
  resolving this peer set). No `--legacy-peer-deps`, no `npm audit fix`, no lockfile regeneration. The resulting
  lockfile installs cleanly with the npm 10 that ships with Node 22 (`npm ci`), and `npm ls` reports no invalid peers.
* Lockfile changes are limited to the build and test tooling: vite, esbuild (and its platform binaries), vitest and
  `@vitest/*`, chai, es-module-lexer, std-env, tinyexec, tinyrainbow; picomatch 4 and fdir now nest under vite.
  Removed as obsolete: tinypool, vite-node, cac, check-error, deep-eql, loupe, pathval, strip-literal, tinyspy.
  Unchanged: every `@ethereumjs/*` package, `@noble/*`, ethers, ws, React and lucide-react.
* Configuration changes: none (`vite.config.js` and the test file are unchanged).
* Results: tests 6/6; production build ok (1,334,134 bytes, from 1,325,406); Pages-style build
  (`VITE_DEMO_AUTOSTART=true`) ok; the demo, rendered in headless Chrome, produces identical page text before and
  after (chain auto-starts, same accounts and balances). `npm audit` in `web/`: 0 findings.

**Still do not regenerate the lockfile or run `npm audit fix --force`.** A fresh lockfile moves `@ethereumjs/*` to
10.2.0 and `@noble/*` to 2.x, and 3 of the 6 demo-chain tests then fail. Pinning those ranges is a sensible later step.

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

* `web/`: none (audit 0 after the upgrade).
* Repository root (Hardhat, contracts): 49 findings (7 high, 0 critical); 20 affect production dependencies (4 high:
  `@openzeppelin/contracts`, `@openzeppelin/contracts-upgradeable`, `@chainlink/contracts`, ethers/ws). Not part of
  this authorization. OpenZeppelin advisories need a contract-by-contract review before any upgrade, as they can
  change deployed bytecode.
