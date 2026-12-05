import type { SoundEffect } from '../../platform';
import type { Reaction } from './rules';

/** Soft rumbles, one every 45 ms: the purr. */
const purr: SoundEffect = Array.from({ length: 16 }, (_, i) => ({
  wave: 'noise' as const,
  lowpass: 260,
  duration: 0.035,
  delay: i * 0.045,
  volume: 0.5,
}));

/** Four light paw taps. */
const jog: SoundEffect = Array.from({ length: 4 }, (_, i) => ({
  wave: 'noise' as const,
  lowpass: 1400,
  duration: 0.04,
  delay: i * 0.11,
  volume: 0.35,
}));

/** A sound synthesized in code for each thing the cat does when petted. */
export const reactionSounds: Record<Reaction, SoundEffect> = {
  // A short "mew": up, then down.
  smile: [
    {
      wave: 'triangle',
      frequency: 620,
      endFrequency: 900,
      duration: 0.1,
      volume: 0.5,
    },
    {
      wave: 'triangle',
      frequency: 900,
      endFrequency: 560,
      duration: 0.16,
      delay: 0.1,
      volume: 0.45,
    },
  ],
  // A springy hop.
  jump: [
    {
      wave: 'sine',
      frequency: 260,
      endFrequency: 880,
      duration: 0.22,
      volume: 0.6,
    },
  ],
  jog,
  // A slow, sliding yawn.
  stretch: [
    {
      wave: 'sawtooth',
      frequency: 420,
      endFrequency: 220,
      duration: 0.7,
      lowpass: 900,
      volume: 0.25,
    },
  ],
  purr,
};
