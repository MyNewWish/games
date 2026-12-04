import { describe, expect, it } from 'vitest';
import { pet, pickReaction, startState } from './rules';

/** Randomness that returns the given values in turn. */
const sequence =
  (...values: number[]) =>
  () => {
    const value = values.shift();
    if (value === undefined) throw new Error('ran out of random values');
    return value;
  };

describe('Sit Cat rules', () => {
  it('picks reactions across the whole set', () => {
    expect(pickReaction(sequence(0))).toBe('smile');
    expect(pickReaction(sequence(0.25))).toBe('jump');
    expect(pickReaction(sequence(0.5))).toBe('jog');
    expect(pickReaction(sequence(0.65))).toBe('stretch');
    expect(pickReaction(sequence(0.99))).toBe('purr');
  });

  it('never repeats the previous reaction straight away', () => {
    expect(pickReaction(sequence(0), 'smile')).toBe('jump');
    expect(pickReaction(sequence(0.99), 'purr')).toBe('stretch');
    expect(pickReaction(sequence(0.5), 'jump')).toBe('stretch');
  });

  it('starts with the saved pets count and no reaction', () => {
    expect(startState(7)).toEqual({ pets: 7, reaction: undefined });
  });

  it.each([undefined, 'seven', -3, 2.5, Number.NaN, null])(
    'starts from zero pets when the saved count is %s',
    (saved) => {
      expect(startState(saved).pets).toBe(0);
    },
  );

  it('counts each pet and reacts', () => {
    const first = pet(startState(undefined), sequence(0.25));
    const second = pet(first, sequence(0.25));

    expect(first).toEqual({ pets: 1, reaction: 'jump' });
    expect(second).toEqual({ pets: 2, reaction: 'jog' });
  });
});
