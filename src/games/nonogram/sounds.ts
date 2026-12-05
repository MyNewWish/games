import type { SoundEffect } from '../../platform';

/** A soft pluck as a cell fills. */
export const fillSound: SoundEffect = [
  {
    wave: 'triangle',
    frequency: 520,
    endFrequency: 440,
    duration: 0.06,
    volume: 0.35,
  },
];

/** A dry tick as a cell is crossed out. */
export const crossSound: SoundEffect = [
  { wave: 'noise', lowpass: 2500, duration: 0.03, volume: 0.25 },
];

/** A soft falling note as marks are cleared. */
export const clearSound: SoundEffect = [
  {
    wave: 'sine',
    frequency: 420,
    endFrequency: 300,
    duration: 0.07,
    volume: 0.25,
  },
];

/** Two bright notes when a row or column matches its clue. */
export const lineSound: SoundEffect = [
  { wave: 'sine', frequency: 880, duration: 0.09, volume: 0.3 },
  {
    wave: 'sine',
    frequency: 1174.66,
    duration: 0.12,
    delay: 0.07,
    volume: 0.3,
  },
];

/** A whoosh for undo and redo. */
export const undoSound: SoundEffect = [
  { wave: 'noise', lowpass: 900, duration: 0.08, volume: 0.2 },
];

/** A rising arpeggio when the picture appears: C, E, G, C, E. */
export const solvedSound: SoundEffect = [
  523.25, 659.25, 783.99, 1046.5, 1318.51,
].map((frequency, i) => ({
  wave: 'triangle',
  frequency,
  duration: 0.22,
  delay: 0.12 + i * 0.09,
  volume: 0.4,
}));
