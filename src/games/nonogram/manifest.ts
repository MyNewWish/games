import type { GameManifest } from '../../platform';
import clipMp4 from './preview/clip.mp4';
import clipWebm from './preview/clip.webm';
import poster from './preview/poster.webp';

export const manifest: GameManifest = {
  id: 'nonogram',
  title: 'Nonogram',
  description:
    'Use the number clues to fill the grid and reveal a hidden picture.',
  tags: ['Puzzle', 'Logic'],
  preview: { poster, video: { webm: clipWebm, mp4: clipMp4 } },
  credit: {
    author: 'MyNewWish',
    sourceUrl:
      'https://github.com/MyNewWish/games/tree/main/src/games/nonogram',
    license: 'MIT',
  },
  controls: {
    touch:
      'Pick Fill or Cross, then tap a cell or drag along a row or column to mark several. Tap a marked cell to clear it.',
    keyboard:
      'Move with the arrow keys or W, A, S, D. Press Space to fill and X to cross out (hold either while moving to mark a line), Backspace to clear, Z to undo and Y to redo.',
    mouse:
      'Left-click or drag to fill cells, right-click or right-drag to cross them out. Click a marked cell to clear it.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
