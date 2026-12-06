import { describe, expect, it } from 'vitest';
import { moveFeedback } from './move-feedback.ts';
import type { Status } from './rules.ts';
import {
  clashSound,
  fanfareSound,
  noteSound,
  placeSound,
  unitSound,
  winSound,
} from './sounds.ts';

const playing: Status = {
  solved: false,
  hasMove: true,
  clashes: [],
  completed: [],
};

const move = {
  before: playing,
  after: playing,
  digit: 4,
  sound: placeSound(4),
  difficulty: 'easy',
} as const;

describe('moveFeedback', () => {
  it('plays the move’s own sound when nothing else happened', () => {
    expect(moveFeedback(move)).toEqual({ sound: placeSound(4) });
    expect(moveFeedback({ ...move, sound: noteSound })).toEqual({
      sound: noteSound,
    });
  });

  it('stays quiet for a move without a sound (undo)', () => {
    expect(
      moveFeedback({
        ...move,
        sound: undefined,
        after: { ...playing, clashes: [0, 3] },
      }),
    ).toEqual({});
  });

  it('warns about a new clash', () => {
    expect(
      moveFeedback({ ...move, after: { ...playing, clashes: [0, 3] } }),
    ).toEqual({ sound: clashSound, announcement: '4 clashes with another 4.' });
  });

  it('plays the move’s sound when a clash was already there', () => {
    const clashing = { ...playing, clashes: [0, 3] };
    expect(
      moveFeedback({ ...move, before: clashing, after: clashing }),
    ).toEqual({ sound: placeSound(4) });
  });

  it('names the units a move completed, and only the new ones', () => {
    const before = {
      ...playing,
      completed: [{ kind: 'column', index: 8 }],
    } as const;
    const after = {
      ...playing,
      completed: [
        { kind: 'row', index: 0 },
        { kind: 'column', index: 8 },
        { kind: 'box', index: 2 },
      ],
    } as const;
    expect(moveFeedback({ ...move, before, after })).toEqual({
      sound: unitSound,
      announcement: 'Row 1, Box 3 complete.',
    });
  });

  it('puts a new clash before a completed unit', () => {
    const after = {
      ...playing,
      clashes: [10, 20],
      completed: [{ kind: 'row', index: 0 }],
    } as const;
    expect(moveFeedback({ ...move, after })).toEqual({
      sound: clashSound,
      announcement: '4 clashes with another 4.',
    });
  });

  it('celebrates a solve, even by undo', () => {
    const solved = { ...playing, solved: true };
    const expected = {
      sound: winSound,
      announcement:
        'Solved! Press 1, 2 or 3 for an Easy, Medium or Hard puzzle, or Enter for Medium.',
    };
    expect(
      moveFeedback({ ...move, difficulty: 'medium', after: solved }),
    ).toEqual(expected);
    expect(
      moveFeedback({
        ...move,
        difficulty: 'medium',
        after: solved,
        sound: undefined,
      }),
    ).toEqual(expected);
  });

  it('plays a fanfare and leads with the count at a milestone', () => {
    expect(
      moveFeedback({
        ...move,
        difficulty: 'hard',
        after: { ...playing, solved: true },
        milestone: { solved: 25, kind: 'big' },
      }),
    ).toEqual({
      sound: fanfareSound('big'),
      announcement:
        '25 puzzles solved! Solved! Press 1, 2 or 3 for an Easy, Medium or Hard puzzle, or Enter for Hard.',
    });
  });
});
