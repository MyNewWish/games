import { describe, expect, it } from 'vitest';
import type { SoundEffect } from '../../platform';
import { fanfareSound, winSound } from './sounds';

/** When the last note of an effect stops, in seconds. */
const length = (effect: SoundEffect) =>
  Math.max(
    ...effect.map((note) =>
      'duration' in note ? (note.delay ?? 0) + note.duration : 0,
    ),
  );

describe('fanfareSound', () => {
  it('plays longer than the plain win sound', () => {
    expect(length(fanfareSound('normal'))).toBeGreaterThan(length(winSound));
  });

  it('plays longer still for a big milestone', () => {
    expect(length(fanfareSound('big'))).toBeGreaterThan(
      length(fanfareSound('normal')),
    );
  });

  it('stays within what the platform plays: notes up to 5 s, delays up to 10 s', () => {
    for (const kind of ['normal', 'big'] as const) {
      for (const note of fanfareSound(kind)) {
        if (!('duration' in note)) throw new Error('fanfare is synthesized');
        expect(note.duration).toBeLessThanOrEqual(5);
        expect(note.delay ?? 0).toBeLessThanOrEqual(10);
      }
    }
  });
});
