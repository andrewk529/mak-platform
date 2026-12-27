# GitHub Pages publishing: permission-hardening options (27 Dec 2026)

**Comparison only.** `pages.yml` is unchanged and no deployment was started.

## Today

`pages.yml` runs on pushes to `main` that touch `web/**` and on manual dispatch, never on pull requests. One job
with `contents: write` checks out the code, runs `npm ci`, the tests and the build, then force-pushes `dist/` as a
single fresh commit to `gh-pages`.

Weak points: the write-capable token is available for the whole job, including while `npm ci` and the tests run
third-party package code. `actions/checkout` keeps the token in `.git/config` by default, so any dependency script
could push to the repository. Also, `gh-pages` keeps no history: each publish replaces it.

## Options

| | A: split jobs, keep `gh-pages` branch | B: GitHub's Pages deployment actions |
| --- | --- | --- |
| How | `build` job (`contents: read`, `persist-credentials: false`): install, test, build, upload artifact. `publish` job (`contents: write`): download artifact and force-push to `gh-pages`. No package code runs in the write job | `build` job (`contents: read`): install, test, build, `actions/upload-pages-artifact`. `deploy` job (`pages: write`, `id-token: write`, environment `github-pages`): `actions/deploy-pages` |
| Least privilege | Better: write only in a short job that runs no dependency code. Still `contents: write`, which could push any branch | Best: no job can write repository contents; the deploy job can only publish a Pages site |
| Deployment isolation | Moderate: same repository-wide write scope | Strong: `github-pages` environment can be restricted to `main` (deployment branch policy) |
| Credential exposure | Token absent while third-party code runs | Same, and the deploy credential is a short-lived OIDC token scoped to Pages |
| Compatibility with the demo | Identical: same build (`VITE_DEMO_AUTOSTART=true`), same `gh-pages` branch, same URL | Same build and URL, but the repository's Pages source must be switched from "Deploy from a branch" to "GitHub Actions" (a settings change) |
| Rollback | Revert the commit on `main` and re-run; or re-run an earlier workflow run (it rebuilds from that commit). `gh-pages` has no history, so there is no branch-level rollback | Re-run an earlier successful run while its artifact is retained (90 days by default); or switch the Pages source back to the existing `gh-pages` branch, which stays in place as a fallback |
| Effort | About 30 minutes; one manual run to verify | About 45 minutes plus the settings switch; one manual run to verify |
| Cost | $0 (public repository; minutes are free for public repos) | $0 |

## Recommendation

Option B gives the strongest isolation, and its rollback is simple (switch back to `gh-pages`). Option A is the
smaller change if you prefer not to touch repository settings. Either requires your separate authorization for the
workflow change, plus a one-time manual run to verify the live demo. Both apply equally to adding
`permissions: contents: read` to `ci.yml`, which today inherits the repository default.
