# Store UX design

The approved UX for the game store and play page ([#2](https://github.com/MyNewWish/games/issues/2)).
This folder is the in-repo copy, for people without access to the original Claude Design canvas.

- **`screens/`**: a PNG of every screen (below).
- **[`preview.html`](preview.html)**: an interactive standalone copy. Open it in a browser. Search, tag chips and the play-page buttons work, and the card previews animate. With no URL hash it shows every screen in a gallery. A hash picks one screen, for example `preview.html#screen=store&phone=1&dark=1` or `#screen=play&overlay=credits`. The gallery draws the screens inline rather than in iframes, so it also works where the file is opened as a `data:` URL.
- **[`tokens.json`](tokens.json)**: colours, type, spacing, radius, layout and preview rules. This is the source for the Tailwind theme.
- Original canvas (needs access): https://claude.ai/artifact/GfmKsavuUG7B2QgeDcaJ5v

To regenerate the PNGs after changing `preview.html`, render each `#screen=…` URL with headless Edge or Chrome at the frame size listed below.

## Look

The style is neutral and card-based, and it is our own rather than copied from any app store.
The page background is warm grey with white surfaces. Headings use Space Grotesk and body text uses Inter. There is one blue accent.
Light and dark themes follow the system setting.

## Store home

| Desktop, light                                            | Desktop, dark                                           |
| --------------------------------------------------------- | ------------------------------------------------------- |
| ![Store, desktop, light](screens/store-desktop-light.png) | ![Store, desktop, dark](screens/store-desktop-dark.png) |

| Phone, light                                          | Phone, dark                                         |
| ----------------------------------------------------- | --------------------------------------------------- |
| ![Store, phone, light](screens/store-phone-light.png) | ![Store, phone, dark](screens/store-phone-dark.png) |

- Header: wordmark, plus the search box on desktop. On phones the search box sits under the title, full width, with 16px text so iOS doesn't zoom.
- Search matches title, description and tags, ignoring case and extra spaces. Tag chips combine with the search. On phones the chips scroll sideways.
- "Recently played" lists the most recent game first and is hidden when nothing has been played.
- Grid: 4 columns on desktop, 3 on tablet, 2 on phones.
- **Card previews:** each card plays a short silent looping clip of real gameplay over a poster image. A thin bar along the bottom shows the loop.
  - Clips are 3–6 s, WebM with an optional MP4 fallback, about 300 KB or less, 4:3.
  - They play muted, inline and looped only while the card is on screen, pause off screen, and load lazily.
  - With `prefers-reduced-motion`, Save-Data, or no clip, the card shows the poster.
  - The design mock uses animated drawings in place of real clips.
- The catalogue in the mock is only an example. Sit Cat and 2048 are planned; the other titles just show how the grid fills.

## Store states

| Empty store, phone                                  | No results, desktop, dark                                |
| --------------------------------------------------- | -------------------------------------------------------- |
| ![Empty store](screens/store-empty-phone-light.png) | ![No results](screens/store-no-results-desktop-dark.png) |

- Empty: "No games yet. Check back soon!" (matches `src/strings.ts`). The recently-played row and the tag chips are hidden.
- No results: "No games found", with a "Clear filters" button that resets both the search and the tag.

## Play page

| Desktop, light, credits open                                      | Desktop, dark                                         |
| ----------------------------------------------------------------- | ----------------------------------------------------- |
| ![Play, desktop, credits](screens/play-desktop-light-credits.png) | ![Play, desktop, dark](screens/play-desktop-dark.png) |

| Phone, light                                 | Phone, dark, credits sheet                                         |
| -------------------------------------------- | ------------------------------------------------------------------ |
| ![Play, phone](screens/play-phone-light.png) | ![Play, phone, credits sheet](screens/play-phone-dark-credits.png) |

- The game fills the space under a slim top bar: back, title, Restart, About and Fullscreen. The bar is 60px on desktop with text labels, and 52px on phones with 44px icon-only buttons that have accessible labels.
- About and credits open as a side panel on desktop (380px) and as a bottom sheet over a scrim on phones. The panel shows:
  - the description;
  - how to play by touch, keyboard and mouse (from the manifest);
  - the credits: author, source link and license;
  - saved progress, with a "Reset progress" button.

## Play page states

| Reset confirmation, phone                           | Rotate hint, phone, dark                           | Reset confirmation, desktop, dark                      |
| --------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| ![Reset, phone](screens/play-reset-phone-light.png) | ![Rotate hint](screens/play-rotate-phone-dark.png) | ![Reset, desktop](screens/play-reset-desktop-dark.png) |

- Reset progress always asks first, and it clears only that game's data: "Reset {game} progress? This clears your saved progress for {game} on this device. It can't be undone."
- The rotate hint appears when the device orientation doesn't match the manifest's `orientation`. "Play anyway" dismisses it. The mock uses Breakout as an example landscape game, because Sit Cat works in any orientation.

## Accessibility

- Touch targets are at least 44×44px. Focus is shown as a 2px accent outline with a 2px offset.
- Controls are real `<button>`, `<a>` and `<input>` elements. Icon-only buttons have `aria-label`. Toggle buttons (the tag chips and About) use `aria-pressed`.
- The reset confirmation is an `alertdialog`, and the empty and no-results messages use `role="status"`.
- Secondary text keeps at least 4.5:1 contrast in both themes.

## Frame sizes (for regenerating screenshots)

Desktop store 1280×1180 (no-results 1280×900); phone store 390×1640 (empty 390×844); desktop play 1280×800; phone play 390×844.
