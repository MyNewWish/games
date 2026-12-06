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
      'Tap a cell, then tap a number on the pad to fill it in, or Erase to clear it. Tap Notes to pencil in candidates instead, and Undo to take back a move. Givens are locked. Tap Hint when stuck. Tap Easy, Medium or Hard to switch; each keeps its own game.',
    keyboard:
      'Move with the arrow keys or W, A, S, D. Press 1 to 9 to fill the cell, and 0, Backspace or Delete to clear it. N toggles notes, Ctrl+Z undoes. Press H for a hint. Press Enter for a new puzzle once solved. Tab to Easy, Medium or Hard to switch difficulty; each keeps its own game.',
    mouse:
      'Click a cell, then click a number on the pad to fill it in, or Erase to clear it. Click Notes to pencil in candidates instead, and Undo to take back a move. Click Hint when stuck. Click Easy, Medium or Hard to switch; each keeps its own game.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
