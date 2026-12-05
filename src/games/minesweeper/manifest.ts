import type { GameManifest } from '../../platform';
import clipMp4 from './preview/clip.mp4';
import clipWebm from './preview/clip.webm';
import poster from './preview/poster.webp';

export const manifest: GameManifest = {
  id: 'minesweeper',
  title: 'Minesweeper',
  description:
    'Clear the minefield, using the numbers as clues to find every mine.',
  tags: ['Puzzle', 'Logic'],
  preview: { poster, video: { webm: clipWebm, mp4: clipMp4 } },
  credit: {
    author: 'MyNewWish',
    sourceUrl:
      'https://github.com/MyNewWish/games/tree/main/src/games/minesweeper',
    license: 'MIT',
  },
  controls: {
    touch:
      'Tap a cell to open it. Hold a cell, or turn on Flag mode, to flag a mine. Tap an opened number to open the cells around it once its mines are flagged.',
    keyboard:
      'Move with the arrow keys or W, A, S, D. Press Space or Enter to open, F to flag, 1, 2 or 3 to change difficulty, and G for no-guessing mode.',
    mouse:
      'Left-click to open a cell and right-click to flag it. Click an opened number (or middle-click) to open the cells around it.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
