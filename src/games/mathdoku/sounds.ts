import type { SoundEffect } from '../../platform';

/** A soft wooden tap as a number goes in. */
export const enterSound: SoundEffect = [
  {
    wave: 'triangle',
    frequency: 660,
    endFrequency: 540,
    duration: 0.07,
    volume: 0.35,
  },
];

/** A tiny high tick for a pencil note. */
export const noteSound: SoundEffect = [
  { wave: 'sine', frequency: 1400, duration: 0.03, volume: 0.15 },
];

/** A soft falling note when a cell is cleared. */
export const clearSound: SoundEffect = [
  {
    wave: 'sine',
    frequency: 440,
    endFrequency: 320,
    duration: 0.07,
    volume: 0.25,
  },
];

/** A low buzz when a number clashes with its row, column or cage. */
export const conflictSound: SoundEffect = [
  {
    wave: 'square',
    lowpass: 900,
    frequency: 150,
    endFrequency: 120,
    duration: 0.16,
    volume: 0.3,
  },
];

/** Two bright notes when a cage is filled and makes its target. */
export const cageSound: SoundEffect = [
  { wave: 'sine', frequency: 784, duration: 0.08, volume: 0.3 },
  { wave: 'sine', frequency: 1046.5, duration: 0.12, delay: 0.07, volume: 0.3 },
];

/** A whoosh for undo and redo. */
export const undoSound: SoundEffect = [
  { wave: 'noise', lowpass: 900, duration: 0.08, volume: 0.2 },
];

/** A rising run when the grid is solved: C, D, E, G, C. */
export const solvedSound: SoundEffect = [
  523.25, 587.33, 659.25, 783.99, 1046.5,
].map((frequency, i) => ({
  wave: 'triangle',
  frequency,
  duration: 0.2,
  delay: 0.1 + i * 0.09,
  volume: 0.4,
}));
