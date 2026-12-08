import type { SoundEffect, SoundNote } from '../../platform';
import type { Effect, Jump } from './rules';

/**
 * Sound effects synthesized in code; the original's sound files have no
 * clear license, so none are shipped.
 */

/** A short knock of tile on tile. */
const clack = (delay = 0, pitch = 1100, volume = 0.45): SoundNote => ({
  wave: 'triangle',
  frequency: pitch,
  endFrequency: pitch * 0.55,
  duration: 0.05,
  volume,
  delay,
});

/** A bell-like tone: a sine with a quieter octave on top. */
const bell = (
  frequency: number,
  delay = 0,
  duration = 0.45,
  volume = 0.35,
): SoundEffect => [
  { wave: 'sine', frequency, duration, volume, delay },
  {
    wave: 'sine',
    frequency: frequency * 2,
    duration: duration * 0.6,
    volume: volume * 0.35,
    delay,
  },
];

/** Picking a tile. */
export const pickSound: SoundEffect = [clack(0, 1250, 0.4)];

/** Letting go of a tile, or two tiles that don't pair. */
export const shakeSound: SoundEffect = [
  {
    wave: 'square',
    frequency: 150,
    endFrequency: 120,
    duration: 0.14,
    lowpass: 700,
    volume: 0.22,
  },
  {
    wave: 'square',
    frequency: 140,
    endFrequency: 110,
    duration: 0.12,
    lowpass: 700,
    volume: 0.2,
    delay: 0.13,
  },
];

/** A pair cleared: two clacks and a ding, higher as a combo grows. */
export function matchSound(combo: number): SoundEffect {
  const step = Math.min(Math.max(combo - 1, 0), 9);
  const pitch = 880 * 2 ** (step / 12);
  return [clack(0), clack(0.05, 950), ...bell(pitch, 0.08, 0.4, 0.3)];
}

/** A tile hopping or two tiles trading places. */
export const jumpSounds: Record<Jump, SoundEffect> = {
  // "Ribbit": two croaks.
  frog: [
    {
      wave: 'square',
      frequency: 320,
      endFrequency: 210,
      duration: 0.08,
      lowpass: 1100,
      volume: 0.3,
    },
    {
      wave: 'square',
      frequency: 300,
      endFrequency: 190,
      duration: 0.1,
      lowpass: 1100,
      volume: 0.3,
      delay: 0.11,
    },
  ],
  // Two quick chirps.
  sparrow: [
    {
      wave: 'sine',
      frequency: 2600,
      endFrequency: 3600,
      duration: 0.06,
      volume: 0.25,
    },
    {
      wave: 'sine',
      frequency: 2800,
      endFrequency: 3900,
      duration: 0.06,
      volume: 0.25,
      delay: 0.09,
    },
  ],
  // A soft drop onto water.
  lotus: [
    {
      wave: 'sine',
      frequency: 900,
      endFrequency: 300,
      duration: 0.16,
      volume: 0.35,
    },
    ...bell(660, 0.12, 0.35, 0.2),
  ],
};

/** The extra sound of a special tile's effect. */
export const effectSounds: Record<Effect, SoundEffect> = {
  // A low gong.
  taijitu: [
    { wave: 'sine', frequency: 196, duration: 1.1, volume: 0.45 },
    { wave: 'sine', frequency: 294, duration: 0.8, volume: 0.2 },
    { wave: 'triangle', frequency: 392, duration: 0.5, volume: 0.12 },
  ],
  // A wobble.
  mutation: Array.from({ length: 6 }, (_, i) => ({
    wave: 'sawtooth' as const,
    frequency: i % 2 === 0 ? 260 : 340,
    endFrequency: i % 2 === 0 ? 340 : 260,
    duration: 0.07,
    lowpass: 1200,
    volume: 0.18,
    delay: 0.15 + i * 0.07,
  })),
  // A sparkle running up.
  gem: [1760, 2217, 2637, 3520].flatMap((frequency, i) =>
    bell(frequency, 0.12 + i * 0.06, 0.25, 0.18),
  ),
  // Tiles clattering as the board is re-dealt.
  joker: Array.from({ length: 10 }, (_, i) =>
    clack(0.15 + i * 0.045, 900 + ((i * 7) % 5) * 90, 0.3),
  ),
  // A gust.
  wind: [
    {
      wave: 'noise',
      lowpass: 700,
      duration: 0.7,
      volume: 0.35,
      delay: 0.1,
    },
    {
      wave: 'noise',
      lowpass: 1500,
      duration: 0.4,
      volume: 0.15,
      delay: 0.25,
    },
  ],
};

/** A dragon run starting: a rumble and a rising roar. */
export const dragonSound: SoundEffect = [
  { wave: 'noise', lowpass: 300, duration: 0.5, volume: 0.4, delay: 0.1 },
  {
    wave: 'sawtooth',
    frequency: 110,
    endFrequency: 220,
    duration: 0.45,
    lowpass: 900,
    volume: 0.25,
    delay: 0.1,
  },
];

/** A phoenix run starting: a bright sweep up. */
export const phoenixSound: SoundEffect = [
  {
    wave: 'triangle',
    frequency: 500,
    endFrequency: 1800,
    duration: 0.4,
    volume: 0.3,
    delay: 0.1,
  },
  ...bell(1800, 0.45, 0.35, 0.2),
];

/** A fresh board: tiles clattering into place. */
export const dealSound: SoundEffect = Array.from({ length: 8 }, (_, i) =>
  clack(i * 0.05, 700 + ((i * 3) % 4) * 120, 0.28),
);

/** The board cleared: a rising arpeggio. */
export const winSound: SoundEffect = [523, 659, 784, 1047].flatMap(
  (frequency, i) => bell(frequency, i * 0.12, i === 3 ? 0.8 : 0.3, 0.35),
);

/** No pairs left: two falling tones. */
export const loseSound: SoundEffect = [
  {
    wave: 'triangle',
    frequency: 392,
    endFrequency: 370,
    duration: 0.3,
    volume: 0.35,
  },
  {
    wave: 'triangle',
    frequency: 311,
    endFrequency: 262,
    duration: 0.6,
    volume: 0.35,
    delay: 0.3,
  },
];

/** A hint: two soft pings, one for each tile. */
export const hintSound: SoundEffect = [
  ...bell(1320, 0, 0.18, 0.2),
  ...bell(1568, 0.12, 0.25, 0.2),
];
