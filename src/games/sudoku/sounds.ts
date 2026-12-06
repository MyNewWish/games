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
