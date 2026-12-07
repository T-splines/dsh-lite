# Contributing

dsh-lite is an unofficial DSH plugin: a lightweight PWA page inside the host. Read [README.en.md](README.en.md) first ([中文](README.md)).

## Development setup

- Node.js ≥ 22 (see `engines.node`). **No build step, no dependencies to install.**
- Backend in `lib/index.js`, frontend in `public/`, tests in `test/*.test.js` (`node:test`).

```bash
npm run check     # node --check the backend, frontend, i18n, theme, and service worker
npm test          # unit tests + release hygiene (CHANGELOG/package.json alignment, …)
npm run test:e2e  # real-host e2e: throwaway dsh web in an isolated DSH_HOME (needs dsh + pnpm, Node ≥ 24)
npm run verify    # all three layers; run at least this before a release
```

The e2e never touches a running instance (own `DSH_HOME`, OS-picked port, fake model); see [e2e/README.md](e2e/README.md).

Restart DSH after backend changes; static files are re-read by mtime. **Exception: a new frontend module file** (a new `public/*.js` that `app.js` imports) — its route is registered at startup, so without a restart it 404s while the new `app.js` is already live, and the page goes blank on a failed module load (hit on 2026-12-02 with `question-answers.js`). Editing an existing file needs no restart; adding one does. Shell-asset versioning (`index.html` / `app.js` / `sw.js`) is described in the README's Development section.

## Commit conventions

- `type: description`, where `type` is `feat` / `fix` / `docs` / `refactor` / `test` / `chore`. Descriptions are written in Chinese, matching the existing history.
- **One logical task per commit** so `git bisect` lands on a single change and `git revert` undoes exactly one thing.
- **Never mix a version bump into a feat / fix commit** — bumps belong to release commits only (below).
- Branch off `main` → commit → PR; CI (`npm run check` + `npm test`) must be green.

## Versioning (SemVer, 0.x reading)

The version describes a **public release**, not a commit count. Bump only when releasing, one version per release:

| Level | Use for | Examples in this repo |
|:--|:--|:--|
| patch `0.0.1` | bug fixes, incremental iteration, UI/UX polish, helper query routes for existing controls, docs-only | drawer grouped by Workspace, view menu, responsive pass, mobile progressive disclosure, title peek, on-demand activity trail |
| minor `0.1.0` | a genuinely new capability area / subsystem: new module, API route backing a new capability, new card type | theme layer, approval card, image input, completion awareness, desktop two-pane redesign |
| major | breaking changes: routes, config, DSH compatibility range | — |

Rule of thumb: **incremental change is a patch even if it is hundreds of lines or adds a helper query route**; minor is reserved for "the user can now do a new kind of thing". Two minors in one evening or short succession almost always mean the level was chosen wrong.

## Release process

Every release aligns atomically: `package.json` version = git tag = GitHub Release (= npm version when published).

1. During development, record changes under `## Unreleased` at the top of `CHANGELOG.md`, grouped as `Added / Changed / Fixed / Removed`.
2. Release commit `chore(release): vX.Y.Z`: **touch exactly two files** — `version` in `package.json`, and `CHANGELOG.md` (rename `Unreleased` to `## X.Y.Z — YYYY-MM-DD` and open a fresh, empty `## Unreleased` above it).
3. `npm run check && npm test` must be green. `test/release.test.js` asserts the newest CHANGELOG release equals `package.json`, releases descend by semver, and an Unreleased block exists.
4. `git tag -a vX.Y.Z` on the release commit; push `main` and the tag. **CI does everything after that** — do not create the Release or run `npm publish` by hand:
   - `publish.yml` runs the tests and version gate on the tag, publishes to npm through OIDC trusted publishing (no long-lived token), then creates the GitHub Release from the CHANGELOG section with `dsh-lite-<ver>.tgz` and the stable `dsh-lite.tgz`.
   - If the version was already published to npm by hand, the publish step is skipped but **the Release is still created** — the plugin storefront reads versions from Release tags.
5. Verify in this order, all of it: workflow green → `npm view dsh-lite@X.Y.Z version --prefer-online` returns the version → registry tarball HTTP 200 → install once into an isolated `DSH_HOME` → `releases/latest/download/dsh-lite.tgz` returns 200.
   - A successful `npm publish` answers `PUT 202`; the page and `npm view` can lag a few minutes. **Do not republish just because you cannot see it yet.**
   - If `npm install` says `ETARGET` while the registry clearly has the version, retry with `--prefer-online` or `--loglevel=http` to rule out the local packument cache before blaming the publish.
6. **Published / pushed tags never move.** Ship a bad version? Release a new patch.

## Privacy: the repo is maintained to a public standard

Assume from the first commit that the repository will become public — personal data in history cannot truly be removed later. **Never commit**: secrets and credentials, real names / emails / phone numbers, private paths (`/Users/<name>/`, `/home/<name>/`), LAN IPs and private domains, device identifiers. Use placeholders in docs (`<name>`, `example.com`, tutorial ranges such as `192.168.1.0/24`).

- Commit with a noreply address: `git config user.email "<id>+<name>@users.noreply.github.com"`.
- Enable the pre-commit gate (blocks private paths, secret-looking assignments, and common token shapes):

  ```bash
  git config core.hooksPath .githooks
  ```

  If `.git/hooks/` already contains hooks installed by another tool (an IDE, for example), do **not** use the line above — it shadows the whole directory. Link or copy `.githooks/pre-commit` to `.git/hooks/pre-commit` instead.
- The gate is a backstop, not a guarantee: LAN IPs and private domains still need a manual audit before release.
