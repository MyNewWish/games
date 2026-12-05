import type { SoundEffect, SoundNote } from '../../platform';

/** A short wooden tick, for opening one cell. */
const tick = (delay = 0, pitch = 760): SoundNote => ({
  wave: 'triangle',
  frequency: pitch,
  endFrequency: pitch * 0.7,
  duration: 0.05,
  volume: 0.4,
  delay,
});

/**
 * Opening cells: one tick for a single cell; a soft sweep with a run of
 * ticks when an open spreads, longer for bigger areas.
 */
export function openSound(cellsOpened: number): SoundEffect {
  if (cellsOpened <= 1) return [tick()];
  const ticks = Math.min(2 + Math.floor(Math.log2(cellsOpened)), 7);
  return [
    {
      wave: 'noise',
      lowpass: 1400,
      duration: 0.05 + ticks * 0.035,
      volume: 0.18,
    },
    ...Array.from({ length: ticks }, (_, i) => tick(i * 0.035, 620 + i * 70)),
  ];
}

/** Two quick knocks as an opened number clears the cells around it. */
export const chordSound: SoundEffect = [
  { wave: 'triangle', frequency: 330, duration: 0.05, volume: 0.4 },
  {
    wave: 'triangle',
    frequency: 440,
    duration: 0.05,
    delay: 0.06,
    volume: 0.4,
  },
];

export const flagSound: SoundEffect = [
  {
    wave: 'square',
    lowpass: 1800,
    frequency: 520,
    endFrequency: 880,
    duration: 0.08,
    volume: 0.3,
  },
];

export const unflagSound: SoundEffect = [
  {
    wave: 'square',
    lowpass: 1800,
    frequency: 700,
    endFrequency: 420,
    duration: 0.07,
    volume: 0.25,
  },
];

/** A rumble and a falling thud. */
export const boomSound: SoundEffect = [
  { wave: 'noise', lowpass: 500, duration: 0.6, volume: 0.8 },
  {
    wave: 'sine',
    frequency: 140,
    endFrequency: 40,
    duration: 0.5,
    volume: 0.7,
  },
];

/** A rising arpeggio: G, C, E, G. */
export const winSound: SoundEffect = [392, 523.25, 659.25, 783.99].map(
  (frequency, i) => ({
    wave: 'triangle',
    frequency,
    duration: 0.16,
    delay: 0.1 + i * 0.1,
    volume: 0.45,
  }),
);
