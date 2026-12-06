import type { SoundEffect } from '../../platform';

/** A soft wooden tap as a digit goes in, a little higher for higher digits. */
export function placeSound(digit: number): SoundEffect {
  const frequency = 520 + digit * 24;
  return [
    {
      wave: 'triangle',
      frequency,
      endFrequency: frequency * 0.8,
      duration: 0.07,
      volume: 0.35,
    },
  ];
}

/** A light pencil tick as a note goes in or out. */
export const noteSound: SoundEffect = [
  {
    wave: 'sine',
    frequency: 1320,
    endFrequency: 1180,
    duration: 0.04,
    volume: 0.2,
  },
];

/** A soft low double buzz when a digit breaks a rule. */
export const clashSound: SoundEffect = [0, 0.09].map((delay) => ({
  wave: 'square' as const,
  frequency: 160,
  endFrequency: 140,
  duration: 0.07,
  delay,
  volume: 0.18,
  lowpass: 900,
}));

/** A quick two-note chime when a row, column or box is complete. */
export const unitSound: SoundEffect = [659.25, 987.77].map((frequency, i) => ({
  wave: 'triangle' as const,
  frequency,
  duration: 0.16,
  delay: i * 0.08,
  volume: 0.3,
}));

/** A rising arpeggio (C, E, G, C) with a held chord underneath. */
export const winSound: SoundEffect = [
  ...[523.25, 659.25, 783.99, 1046.5].map((frequency, i) => ({
    wave: 'triangle' as const,
    frequency,
    duration: 0.18,
    delay: 0.08 + i * 0.11,
    volume: 0.45,
  })),
  ...[523.25, 659.25, 783.99].map((frequency) => ({
    wave: 'sine' as const,
    frequency,
    duration: 0.9,
    delay: 0.52,
    volume: 0.2,
  })),
];
