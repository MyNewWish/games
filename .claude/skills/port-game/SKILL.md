---
name: port-game
description: Port an open-source game from a GitHub repo URL into this platform as a new game in src/games/<id>/. Use when asked to port, import or bring in a game from a repo.
---

# Port a game

Turn a game from a GitHub repo into a platform game: a strict-TypeScript rewrite with our own preview, credited to its author. AGENTS.md holds the rules this skill applies (game rules, porting licensing, tests, code style); read it first.

**Stop and ask** the maintainer, and wait for the answer, whenever this skill says _ask_ or anything is ambiguous: a license, an asset's license, a feature that needs a backend, or what to drop. Say what you found and what you propose.

## 1. Clone into scratch

Shallow-clone into your scratchpad (or another temp folder outside the repo):

```sh
git clone --depth 1 <url> <scratch>/<repo-name>
```

Done when: the source is on disk outside the repo and you have noted the commit hash (`git -C <dir> rev-parse HEAD`).

## 2. License gate

```sh
pnpm license-gate <scratch>/<repo-name>
```

- `PROCEED` (exit 0): permissive license (MIT, Apache-2.0, BSD, zlib, ISC, …). Continue.
- `ASK` (exit 2): GPL family (the game's folder would become GPL), mixed, or unrecognised text. Stop and ask; continue only on an explicit yes.
- `REFUSE` (exit 3): no license file. First check the README and subfolders for a license statement; if one exists, treat it as `ASK`. Otherwise refuse the port, tell the maintainer why, and stop here.

Then read the license files yourself: the gate reads only the repo's top folder. Check for sub-licenses (vendored code, `assets/`, fonts, sounds, a README that restricts art). Any asset whose license is unclear: ask, or plan to make our own. Bundled web fonts often ship without their license file (2048's Clear Sans did); use the system font stack instead.

Sound files get their own verdict: list each one with its license. Sounds often come from sample sites under terms different from the code's, so a sound is keepable only when a license file or credit names its permissive terms; keep that file (or the credit, as `SOUNDS.md`) beside the sounds in the game folder. Any other sound: ask, or put it on the make-our-own list to synthesize in code (step 4).

Done when: the verdict is PROCEED (or the maintainer said yes), and every asset, each sound file included, is either clearly licensed or on the make-our-own list.

## 3. Inventory and strip

List every source file and asset, and what each does. Mark for removal everything AGENTS.md (Porting games, Game rules) excludes, plus social widgets and any request to another origin. Backend features are dropped by default; if the core game needs a backend, ask.

Done when: every file is marked keep, rewrite, drop or replace, and the removal list is written down for the PR description.

## 4. Rewrite

Create `src/games/<id>/` (`<id>` in kebab-case; it is the URL slug). Rewrite in strict TypeScript, keeping the game's behaviour:

- `rules.ts`: pure game rules, no DOM. Randomness is injected (a `() => number` parameter), so tests are deterministic. Document the order the rules draw random numbers (2048: a spawn draws the value, then the cell); the tests' worked examples depend on it. Declare saved-data shapes with `type`, not `interface`, so they are assignable to `JsonValue` for `ctx.storage.set`.
- `game.ts`: exports `mount(container, ctx)` from the game contract (`src/platform/game-contract.ts`); renders the game, wires input, returns `unmount`/`restart` (and `pause`/`resume` if the game has time in it). The preview harness loads this exact file name. Keys pressed inside the game always reach `ctx.input.onKeys`, so when the game has its own buttons (Try again, Keep going), leave Space and Enter unmapped and the focused button presses natively; focus the button when it appears.
- `manifest.ts`: see step 6. `load: () => import('./game')`.
- Follow AGENTS.md Game rules (storage, input kit, three input methods, self-hosted assets, prefixed CSS). Import each kept asset from the game folder so Vite bundles it.
- Sound, on one of two paths (how to play it: AGENTS.md, Game rules):
  - **Licensed original files**, when step 2 kept them: copy them into the game folder and play them as files.
  - **Synthesized in code**, when the original has no sounds or their license is unclear: write a `sounds.ts` of effects built from notes, as Sit Cat's `sounds.ts` does (the 2048 port took this path).

  Give each event the original sounded its own effect; with no original sounds, each main player action and each end state (win, loss).

Sit Cat (`src/games/sit-cat/`) is the reference layout.

Done when: `pnpm typecheck` and `pnpm lint` pass and the game runs in `pnpm dev` at `/<id>/`.

## 5. Unit tests

Write `rules.test.ts` against the rules module's public functions, with injected randomness and expected values from worked examples (AGENTS.md, Tests). Work each example by hand through every random draw, including what a move spawns afterwards. Restoring saved data is the easiest way to set up a test board; give the rules a `restore`/`serialize` pair and test that too. Cover the core moves, scoring, win/lose, and loading saved data that is missing or invalid.

Done when: `pnpm vitest run src/games/<id>` passes and every rule the game has is exercised.

## 6. Manifest and credit

In `manifest.ts`: title, description, tags, `controls` (one sentence each for touch, keyboard and mouse), `orientation`, `preview` (step 7), and `credit` with the original author, the source repo URL, and the license name from step 2. Copy the original LICENSE file (and any NOTICE) into `src/games/<id>/` unchanged.

Then run `pnpm readme` to add the game to the README's games table (a test fails until you do).

Done when: the registry test passes (`pnpm vitest run src/store/registry.test.ts`), the README lists the game, and `src/games/<id>/LICENSE` exists.

## 7. Record the preview

Previews always come from our own port: film it, rather than reusing the original project's screenshots or art. Write `src/games/<id>/preview-script.ts`, exporting `previewScript: PreviewScript` (see `src/platform/preview-contract.ts`): a short sequence of presses, taps, drags and waits that shows real play, calls `driver.poster()` at a good-looking moment, lasts 3–6 s, and ends looking like it started so the loop is seamless. A game whose state only grows (2048's board) can't end where it started: keep the clip short and let the loop cut. Then:

```sh
pnpm record-preview <id>
```

It films the game alone (fresh storage, seeded randomness, so every run gives the same clip) and writes `preview/clip.webm`, `preview/clip.mp4` and `preview/poster.webp`; prerequisites are in the header of `scripts/record-preview.ts`. Import the three files in the manifest as `preview: { poster, video: { webm, mp4 } }`.

Look at the result (for example, extract frames with `ffmpeg -i clip.webm -vf fps=2,tile=4x3 sheet.png`). Re-run after any visual change to the game.

Done when: the script prints no warnings (3–6 s, clip.webm ≤ ~300 KB) and the frames show the game being played.

## 8. Check in a browser

Run `pnpm build`, then serve the build (`pnpm preview`) and open `/<id>/` at phone (375×812) and desktop sizes. Play it three times: touch only, keyboard only, mouse only. Check each sound plays at its event and the play bar's mute silences it, saved progress survives a reload, Restart works, Reset progress clears it, and the network panel shows no request to another origin. On the store, check the card's preview.

To reach a win or loss quickly, seed a near-finished saved game: in the page, write it to `localStorage` under `games:<id>:<key>` (the platform's prefix), reload, and make the finishing move with each input method.

The in-app browser pane may report `prefers-reduced-motion`, and then the store shows posters only, by design. In that case, check that the built clip files load (status 200, a `video/*` type) rather than watching the card play.

Done when: each input method plays the game to an end (win, loss or a natural stop) at both sizes, with sound, and no console errors.

## Definition of done

- [ ] AGENTS.md definition of done passes.
- [ ] Browser check (step 8) done at phone and desktop sizes with touch, keyboard and mouse.
- [ ] Sound plays and mute silences it.
- [ ] Manifest credit (author, source URL, license) filled in; original LICENSE in the game folder.
- [ ] `preview/clip.webm`, `preview/clip.mp4` and `preview/poster.webp` recorded from our port and used by the manifest.
- [ ] Nothing loads from another origin; ads, trackers and backend features gone.
- [ ] PR description lists the source commit, the license verdict, what was dropped, and any asset made anew (synthesized sounds included).
