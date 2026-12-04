import type { GameManifest } from '../../platform';
import clipMp4 from './preview/clip.mp4';
import clipWebm from './preview/clip.webm';
import poster from './preview/poster.webp';

export const manifest: GameManifest = {
  id: '2048',
  title: '2048',
  description: 'Slide the tiles and join equal numbers to reach the 2048 tile.',
  tags: ['Puzzle', 'Numbers'],
  preview: { poster, video: { webm: clipWebm, mp4: clipMp4 } },
  credit: {
    author: 'Gabriele Cirulli',
    sourceUrl: 'https://github.com/gabrielecirulli/2048',
    license: 'MIT',
  },
  controls: {
    touch: 'Swipe up, down, left or right to slide every tile that way.',
    keyboard: 'Press the arrow keys or W, A, S, D to slide the tiles.',
    mouse: 'Drag across the board in a direction to slide the tiles.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
