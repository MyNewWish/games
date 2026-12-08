import type { GameManifest } from '../../platform';
import clipMp4 from './preview/clip.mp4';
import clipWebm from './preview/clip.webm';
import poster from './preview/poster.webp';

export const manifest: GameManifest = {
  id: 'whatajong',
  title: 'Whatajong',
  description:
    'Mahjong solitaire with a twist: clear matching free tiles, and use dragons, phoenixes, frogs, winds and jokers to score big.',
  tags: ['Puzzle', 'Mahjong'],
  preview: { poster, video: { webm: clipWebm, mp4: clipMp4 } },
  credit: {
    author: 'Pao Ramon',
    sourceUrl: 'https://github.com/masylum/whatajong',
    license: 'MIT',
  },
  controls: {
    touch:
      'Tap two free tiles that match to clear them. Tap Hint to see a pair.',
    keyboard:
      'Move between free tiles with the arrow keys or W, A, S, D, and press Space or Enter to pick one. H shows a pair, Escape lets go, and 1, 2 or 3 deals an Easy, Medium or Hard board.',
    mouse:
      'Click two free tiles that match to clear them. Point at a tile to read what it does.',
  },
  orientation: 'any',
  load: () => import('./game'),
};
