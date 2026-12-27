# GitHub Pages Option B: implementation and rollback plan (27 Dec 2026)

**Status: prepared, not applied.** The owner selected Option B (GitHub's native Pages deployment) as the direction
(instruction of 27 Dec 2026, §7). Changing repository settings, migrating `pages.yml` and deploying each need a separate
authorization. Nothing in this document has been done. Options compared in
`docs/security/PAGES-PERMISSION-OPTIONS-2026-12.md` (on `fix/public-platform-security`).

## Goal

No workflow job can write repository contents. The build job runs third-party package code with a read-only token; the
deploy job runs no package code and holds only `pages: write` and a short-lived OIDC token.

## Proposed `pages.yml` (replaces the current file when authorized)

Action versions are the current majors as published in late 2026 (`configure-pages` v6, `upload-pages-artifact` v5,
`deploy-pages` v5). Confirm on each action's releases page immediately before implementing, and pin to full commit SHAs
if preferred.

```yaml
name: Public demo (GitHub Pages)

on:
  push:
    branches: [main]
    paths:
      - "web/**"
      - ".github/workflows/pages.yml"
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: pages
  cancel-in-progress: false   # never cancel a deployment part-way

jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    defaults:
      run:
        working-directory: web
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: web/package-lock.json
      - run: npm ci
      - run: npm test
      - name: Build the public demo
        run: npm run build
        env:
          VITE_DEMO_AUTOSTART: "true"
      - run: touch dist/.nojekyll
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: web/dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

The build is the same as today (`npm ci`, `npm test`, `npm run build` with `VITE_DEMO_AUTOSTART=true`), so the site and
its URL (`https://andrewk529.github.io/mak-platform/`) stay the same.

## Implementation steps (each step only after authorization)

1. **Record the current state.** Note the live demo works; note the `gh-pages` branch head
   (`git ls-remote https://github.com/andrewk529/mak-platform refs/heads/gh-pages`). Keep `gh-pages`: it is the
   rollback.
2. **Merge the workflow change** to `main` (a pull request containing only `pages.yml`).
3. **Switch the Pages source** (repository Settings → Pages → Build and deployment → Source: "GitHub Actions"). This
   is the settings change. Do it right after step 2 so the site is never left without a publisher.
4. **Restrict the environment.** Settings → Environments → `github-pages` → deployment branches: `main` only.
5. **Run once manually** (Actions → "Public demo (GitHub Pages)" → Run workflow on `main`).
6. **Verify:** both jobs green; the deploy job's log shows the page URL; the live demo loads, auto-starts the in-browser
   chain and a test purchase works; the browser network tab shows the new build.

Cost: $0 (public repository).

## Rollback

Use whichever comes first:

1. **Re-run an earlier successful run** of the new workflow (its artifact is kept 90 days by default).
2. **Switch back to the branch:** Settings → Pages → Source: "Deploy from a branch" → `gh-pages` / root. The last
   branch-published site is served again immediately, because `gh-pages` is left untouched by Option B.
3. **Restore the old workflow:** revert the `pages.yml` commit on `main` (it publishes to `gh-pages` again on the next
   push or manual run) together with step 2.

## Out of scope

`deploy.yml` (contract deployment) is not changed by this plan. `ci.yml` already gets `contents: read` on
`fix/root-dependencies-r1-r2`.
