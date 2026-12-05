import { describe, expect, it } from 'vitest';
import { move, restore, type GameState } from './rules';
import { mergePitch, moveSound } from './sounds';

/** Randomness that returns the given values in turn. */
const sequence =
  (...numbers: number[]) =>
  () => {
    const value = numbers.shift();
    if (value === undefined) throw new Error('ran out of random values');
    return value;
  };

function gameWith(cells: number[][]): GameState {
  const game = restore({ cells, score: 0, won: false, keepPlaying: false });
  if (!game) throw new Error('invalid test board');
  return game;
}

const empty = [0, 0, 0, 0];

/** The notes of one move's sound, with the default wave filled in. */
function soundOf(cells: number[][], random = sequence(0, 0)) {
  const before = gameWith(cells);
  const after = move(before, 'left', random);
  return moveSound(before, after)?.map((note) => ({
    wave: note.wave ?? 'sine',
    frequency: note.frequency,
  }));
}

describe('mergePitch', () => {
  it('rises two semitones per doubling, from middle C for a 4', () => {
    // Equal-tempered note frequencies: C4, D4, E4, F♯5.
    expect(mergePitch(4)).toBeCloseTo(261.63, 1);
    expect(mergePitch(8)).toBeCloseTo(293.66, 1);
    expect(mergePitch(16)).toBeCloseTo(329.63, 1);
    expect(mergePitch(2048)).toBeCloseTo(739.99, 1);
  });
});

describe('moveSound', () => {
  it('is silent for a move that changes nothing', () => {
    expect(soundOf([[2, 0, 0, 0], empty, empty, empty], sequence())).toBe(
      undefined,
    );
  });

  it('swooshes when tiles only slide', () => {
    expect(soundOf([[0, 0, 0, 2], empty, empty, empty])).toEqual([
      { wave: 'noise', frequency: undefined },
    ]);
  });

  it('pops at the pitch of the biggest tile a move makes', () => {
    const sound = soundOf([[2, 2, 0, 0], [8, 8, 0, 0], empty, empty]);

    expect(sound).toHaveLength(2);
    expect(sound?.[1]?.wave).toBe('triangle');
    // The 16 (E4) wins over the 4.
    expect(sound?.[1]?.frequency).toBeCloseTo(329.63, 1);
  });

  it('plays a rising four-note tune on reaching 2048', () => {
    const sound = soundOf([[1024, 1024, 0, 0], [2, 0, 0, 0], empty, empty]);
    const tune = sound?.filter((note) => note.wave === 'square') ?? [];

    expect(tune.map((note) => note.frequency)).toEqual([
      523.25, 659.25, 783.99, 1046.5,
    ]);
  });

  it('plays a falling four-note tune when the game is over', () => {
    const sound = soundOf([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [0, 8, 16, 32],
    ]);
    const tune = sound?.filter((note) => note.wave === 'sine') ?? [];

    expect(tune.map((note) => note.frequency)).toEqual([
      392, 329.63, 261.63, 196,
    ]);
  });
});
