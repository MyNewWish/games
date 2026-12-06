import type { GameManifest } from '../../platform';
import clipMp4 from './preview/clip.mp4';
import clipWebm from './preview/clip.webm';
import poster from './preview/poster.webp';

export const manifest: GameManifest = {
  id: 'sudoku',
  title: 'Sudoku',
  description:
    'Fill the grid so every row, column and box holds 1 to 9 once. Fresh puzzles every time, each with exactly one solution.',
  tags: ['Puzzle', 'Logic'],
  preview: { poster, video: { webm: clipWebm, mp4: clipMp4 } },
  credit: {
    author: 'MyNewWish',
    sourceUrl: 'https://github.com/MyNewWish/games/tree/main/src/games/sudoku',
    license: 'MIT',
  },
  controls: {
    touch:
      'Tap a cell, then a number on the pad to fill it in, or Erase to clear it; givens are locked. Tap Notes to pencil in candidates instead, Undo to take back a move, and Hint to fill in a cell or point out a wrong digit. Tap Easy, Medium or Hard to switch difficulty (each keeps its own game), or New puzzle to start over. Once solved, tap Next or Continue for the difficulty you want, also on the celebration page every fifth solve. Tap Stats to see solved and dropped puzzles.',
    keyboard:
      'Move with the arrow keys or W, A, S, D. Press 1 to 9 to fill the cell, and 0, Backspace or Delete to clear it. N toggles notes, Ctrl+Z (Cmd+Z on a Mac) undoes, and H gives a hint. Once solved, press 1, 2 or 3 for an Easy, Medium or Hard puzzle, or Enter for the same difficulty again; Escape leaves the celebration page. Tab to Easy, Medium or Hard to switch difficulty (each keeps its own game), to New puzzle to start over, or to Stats to see solved and dropped puzzles; Escape closes Stats.',
    mouse:
      'Click a cell, then a number on the pad to fill it in, or Erase to clear it; givens are locked. Click Notes to pencil in candidates instead, Undo to take back a move, and Hint to fill in a cell or point out a wrong digit. Click Easy, Medium or Hard to switch difficulty (each keeps its own game), or New puzzle to start over. Once solved, click Next or Continue for the difficulty you want, also on the celebration page every fifth solve. Click Stats to see solved and dropped puzzles.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
