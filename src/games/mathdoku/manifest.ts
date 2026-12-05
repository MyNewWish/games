import type { GameManifest } from '../../platform';
import clipMp4 from './preview/clip.mp4';
import clipWebm from './preview/clip.webm';
import poster from './preview/poster.webp';

export const manifest: GameManifest = {
  id: 'mathdoku',
  title: 'Mathdoku',
  description:
    'Fill the grid like a Sudoku, so each cage of cells makes its sum or product.',
  tags: ['Puzzle', 'Logic', 'Numbers'],
  preview: { poster, video: { webm: clipWebm, mp4: clipMp4 } },
  credit: {
    author: 'MyNewWish',
    sourceUrl:
      'https://github.com/MyNewWish/games/tree/main/src/games/mathdoku',
    license: 'MIT',
  },
  controls: {
    touch:
      'Tap a cell, then tap a number on the pad. Turn on Notes to pencil in small candidate numbers.',
    keyboard:
      'Move with the arrow keys or W, A, S, D and type a number. Shift + number (or N for notes mode) adds a note. Backspace clears, Z undoes and Y redoes.',
    mouse:
      'Click a cell, then click a number on the pad. Use Notes, Clear, Undo and Redo below the grid.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
