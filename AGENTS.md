# AGENTS.md

Static, backend-less game platform served at games.mynewwish.com (Azure Static Web Apps) and mirrored at mynewwish.com/games (GitHub Pages).
React + strict TypeScript + Tailwind v4, built with Vite. The site is served from the root (`/`); the GitHub Pages build sets `BASE_PATH=/games/`. Code reads the base path from `import.meta.env.BASE_URL`, never hard-coded.
Single-player only. No ads, no trackers, no accounts, no third-party requests.

## Repo map

- `src/store/` — the store UI (game list, search, play page).
- `src/platform/` — the platform used by games. `src/platform/index.ts` is the **only** entry point games may import; the store runs games through `src/platform/host.ts` (storage, input and sound set-up).
- `src/games/<id>/` — one folder per game: `manifest.ts`, `rules.ts`, `game.ts` (exports `mount`), tests, `preview-script.ts` + `preview/` (store clip and poster), LICENSE (for ports). Sit Cat is the reference.
- `src/strings.ts` — all user-facing store text (English only for now; keep it here for future i18n).
- `eslint/rules/` — local lint rules (game boundaries, no direct audio in games, kebab-case file names).
- `.claude/skills/` — project skills: `port-game` ports a game from a GitHub repo.
- `public/staticwebapp.config.json` — Azure Static Web Apps config (serves `404.html` for unknown URLs).
- `scripts/` — dev tools run with Node: `license-gate.ts`, `record-preview.ts` (records a game's store preview via `scripts/preview-harness.html` and `src/tools/preview-harness.ts`), `readme.ts` (regenerates the README's games table), `site-images.ts` (draws the favicons and store share image into `public/`), `load-games.ts` (loads the game registry in Node), `sudoku-benchmark.ts` (`pnpm sudoku-benchmark`: compares npm Sudoku generators with our solver and grader; those libraries are dev-only).
- `src/tools/` — build and tooling logic shared with `vite.config.ts` and `scripts/`: `site-pages.ts` (each built page's title, description, canonical and share tags; a game's share image is its preview poster), `crawler-files.ts` (`sitemap.xml` and `robots.txt`), `readme-games.ts`, `site.ts` (main domain `games.mynewwish.com`).
- `docs/design/store-ux/` — approved store/play-page UX: screenshots, standalone `preview.html`, `tokens.json` (Tailwind theme source). Build UI to match it.
- Product spec: GitHub issue #1; work is tracked as its sub-issues.

## Commands

| Task              | Command                  |
| ----------------- | ------------------------ |
| Dev server        | `pnpm dev`               |
| Unit tests        | `pnpm test`              |
| One test file     | `pnpm vitest run <path>` |
| Lint + formatting | `pnpm lint`              |
| Auto-format       | `pnpm format`            |
| Typecheck         | `pnpm typecheck`         |
| Production build  | `pnpm build`             |
| README games list | `pnpm readme`            |
| Icons + share img | `pnpm site-images`       |

Node 22 (`.nvmrc`), pnpm (version pinned in `package.json`).

## Definition of done

`pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` all pass. CI runs the same on every PR and every push.

## Code style

- Strict TypeScript, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. No `any`.
- Named exports only (tool config files are the exception).
- Kebab-case file names (`store-page.tsx`, `store-page.test.tsx`); lint checks JS/TS files.
- Prettier formats everything (defaults + single quotes). Don't hand-format.
- User-facing store text goes in `src/strings.ts`, not inline. That includes page titles and descriptions: the build writes them into each page's `<head>` (`src/tools/site-pages.ts`).

## Game rules

- A game imports only its own files, `src/platform` (the public entry), or npm packages.
  Enforced by the `local/game-boundaries` lint rule.
- Games never touch `localStorage`, `sessionStorage` or `indexedDB` directly (lint-enforced); use the platform's game storage (`ctx.storage`).
- Every game has sound, and plays it only through `ctx.sound` (never `new Audio()`, `AudioContext` or `<audio>`; enforced by the `local/game-no-direct-audio` lint rule). The platform owns the site-wide mute in the play bar and stops sound on unmount and hidden tabs, so games never check for mute. Sit Cat's `sounds.ts` shows sound effects synthesized in code; keep them out of the rules module. A port that keeps licensed original sounds imports each file (Vite bundles it) and plays it as `{ file: url }` in an effect; call `ctx.sound.preload` on mount.
- Prefer the platform input kit (`ctx.input`: swipes, key mapping, unified pointer) over raw listeners; its listeners are removed on unmount.
- No network requests to other origins: no CDNs, external fonts, analytics or ads. Self-host assets. (Not lint-enforced; reviewers check.)
- Every game must be fully playable with **touch only**, **keyboard only** and **mouse only**.
- Each game has a manifest with credit (author, source URL, license). The game registry must reject manifests with missing fields (arrives with the registry ticket).
- Keep pure game rules separate from rendering so the rules can be unit-tested.
- Start every CSS class and keyframe name a game defines with its id (`sit-cat-…`); game CSS is global once loaded. A CSS class can't start with a digit, so an id like `2048` gets a `g` in front (`g2048-…`).

## Porting games (licensing)

- Only port permissively licensed sources (MIT, Apache-2.0, BSD, zlib, …).
- GPL: stop and ask the maintainer. No license: refuse.
- Keep the original LICENSE file in the game folder and credit the original author.
- Don't ship assets whose license is unclear; make our own.
- Remove ads, trackers and backend-only features (leaderboards, multiplayer).

## Tests

- Vitest + React Testing Library (jsdom). Tests sit next to the code as `*.test.ts(x)`.
- Test behaviour through public seams only:
  - **Store**: render the whole app with a fake game registry and in-memory storage; act like a user.
  - **Games**: test the game's rules module through its public functions; inject randomness.
- No snapshot tests. No tests of private helpers, internal state or CSS classes. No coverage threshold (for now).
- Import `describe`/`it`/`expect` from `vitest` explicitly; test globals are off.
- Expected values come from worked examples or the spec, never recomputed the way the code does.

## Git

- Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`, `ci:`.
- Work on a branch and open a PR into `main`; CI must pass. Commit directly to `main` only when the maintainer says so.
- Merging to `main` does not deploy. To release, tag a commit on `main` and push the tag:
  `git tag v0.1.0 && git push origin v0.1.0`. CI checks the tag is on `main`, then deploys to Azure Static Web Apps and GitHub Pages.
- Manual repo settings (maintainer): repo secret `AZURE_STATIC_WEB_APPS_API_TOKEN` (the Static Web App's deployment token); Pages source = "GitHub Actions"; `github-pages` environment allows deploys from tags `v*`; branch protection on `main` requiring CI.
