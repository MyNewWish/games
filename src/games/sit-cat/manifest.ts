import type { GameManifest } from '../../platform';
import clipMp4 from './preview/clip.mp4';
import clipWebm from './preview/clip.webm';
import poster from './preview/poster.webp';

export const manifest: GameManifest = {
  id: 'sit-cat',
  title: 'Sit Cat',
  description: 'Pet a sitting cat and see what it does next.',
  tags: ['Casual', 'Relaxing'],
  preview: { poster, video: { webm: clipWebm, mp4: clipMp4 } },
  credit: {
    author: 'MyNewWish',
    sourceUrl: 'https://github.com/MyNewWish/games/tree/main/src/games/sit-cat',
    license: 'MIT',
  },
  controls: {
    touch: 'Tap anywhere to pet the cat.',
    keyboard: 'Press Space or Enter to pet the cat.',
    mouse: 'Click anywhere to pet the cat.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
