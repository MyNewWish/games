# mynewwish games

Free single-player games that run in your browser. **[Play at games.mynewwish.com](https://games.mynewwish.com)**

- **Free**, with **no ads**, **no trackers** and **no accounts**.
- Your progress is saved in your browser, on your device only.
- Every game plays with touch only, keyboard only or mouse only.

## Games

<!-- prettier-ignore-start -->
<!-- games:start -->
| Game | Description | Tags | Original author | License |
| --- | --- | --- | --- | --- |
| [2048](https://games.mynewwish.com/2048/) | Slide the tiles and join equal numbers to reach the 2048 tile. | Puzzle, Numbers | [Gabriele Cirulli](https://github.com/gabrielecirulli/2048) | MIT |
| [Minesweeper](https://games.mynewwish.com/minesweeper/) | Clear the minefield, using the numbers as clues to find every mine. | Puzzle, Logic | [MyNewWish](https://github.com/MyNewWish/games/tree/main/src/games/minesweeper) | MIT |
| [Sit Cat](https://games.mynewwish.com/sit-cat/) | Pet a sitting cat and see what it does next. | Casual, Relaxing | [MyNewWish](https://github.com/MyNewWish/games/tree/main/src/games/sit-cat) | MIT |
| [Sudoku](https://games.mynewwish.com/sudoku/) | Fill the grid so every row, column and box holds 1 to 9 once. Fresh puzzles every time, each with exactly one solution. | Puzzle, Logic | [MyNewWish](https://github.com/MyNewWish/games/tree/main/src/games/sudoku) | MIT |
| [Whatajong](https://games.mynewwish.com/whatajong/) | Mahjong solitaire with a twist: clear matching free tiles, and use dragons, phoenixes, frogs, winds and jokers to score big. | Puzzle, Mahjong | [Pao Ramon](https://github.com/masylum/whatajong) | MIT |
<!-- games:end -->
<!-- prettier-ignore-end -->

## Built with

React, strict TypeScript and Tailwind CSS, built with Vite. There's no backend: the site is static files, served at [games.mynewwish.com](https://games.mynewwish.com) and mirrored at [mynewwish.com/games](https://mynewwish.com/games/).

## Develop

Needs Node 22 (see `.nvmrc`) and pnpm.

| Task                       | Command          |
| -------------------------- | ---------------- |
| Install                    | `pnpm install`   |
| Dev server                 | `pnpm dev`       |
| Unit tests                 | `pnpm test`      |
| Lint + formatting          | `pnpm lint`      |
| Typecheck                  | `pnpm typecheck` |
| Production build           | `pnpm build`     |
| Update this README's games | `pnpm readme`    |

## Add or port a game

Each game lives in its own folder under `src/games/<id>/`, with a manifest that credits its author, source and license. Sit Cat is the reference game.

To bring in an open-source game, use the `port-game` skill in `.claude/skills/`. Only permissively licensed sources (MIT, Apache-2.0, BSD, zlib, …) are ported, and the original LICENSE stays with the game.

[AGENTS.md](AGENTS.md) has the full rules: code style, game boundaries, tests and releases.

## License

[MIT](LICENSE). Ported games keep their original licenses, listed above and in each game's folder.
