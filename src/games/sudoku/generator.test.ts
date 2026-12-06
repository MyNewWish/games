import { describe, expect, it } from 'vitest';
import { generate, seededRandom } from './generator.ts';
import { grade } from './grader.ts';
import { countSolutions } from './solver.ts';

const clues = (grid: readonly number[]) =>
  grid.filter((digit) => digit !== 0).length;

describe('generate easy', () => {
  for (const seed of [1, 2, 3, 42, 2024]) {
    it(`gives a unique Easy puzzle with 36–45 clues (seed ${String(seed)})`, () => {
      const { givens, solution } = generate('easy', seededRandom(seed));
      expect(countSolutions(givens)).toBe(1);
      expect(grade(givens)).toBe('easy');
      expect(clues(givens)).toBeGreaterThanOrEqual(36);
      expect(clues(givens)).toBeLessThanOrEqual(45);
      expect(solution.every((digit) => digit >= 1 && digit <= 9)).toBe(true);
      givens.forEach((digit, index) => {
        if (digit !== 0) expect(digit).toBe(solution[index]);
      });
    });
  }

  it('gives the same puzzle for the same seed', () => {
    expect(generate('easy', seededRandom(7))).toEqual(
      generate('easy', seededRandom(7)),
    );
  });

  it('gives different puzzles for different seeds', () => {
    expect(generate('easy', seededRandom(7)).givens).not.toEqual(
      generate('easy', seededRandom(8)).givens,
    );
  });
});

describe('seededRandom', () => {
  it('repeats its numbers for the same seed, all in [0, 1)', () => {
    const a = seededRandom(123);
    const b = seededRandom(123);
    const first = Array.from({ length: 100 }, () => a());
    expect(Array.from({ length: 100 }, () => b())).toEqual(first);
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
  });

  it('gives different numbers for different seeds', () => {
    expect(seededRandom(1)()).not.toBe(seededRandom(2)());
  });

  it('makes generate repeatable', () => {
    expect(generate('hard', seededRandom(5))).toEqual(
      generate('hard', seededRandom(5)),
    );
  });
});

describe('generate medium and hard', () => {
  const cases = [
    { difficulty: 'medium', min: 28, max: 35 },
    { difficulty: 'hard', min: 22, max: 30 },
  ] as const;
  for (const { difficulty, min, max } of cases) {
    for (const seed of [1, 2, 3, 42, 2024]) {
      it(`gives a unique ${difficulty} puzzle with ${String(min)}–${String(max)} clues (seed ${String(seed)})`, () => {
        const { givens, solution } = generate(difficulty, seededRandom(seed));
        expect(countSolutions(givens)).toBe(1);
        expect(grade(givens)).toBe(difficulty);
        expect(clues(givens)).toBeGreaterThanOrEqual(min);
        expect(clues(givens)).toBeLessThanOrEqual(max);
        givens.forEach((digit, index) => {
          if (digit !== 0) expect(digit).toBe(solution[index]);
        });
      });
    }

    it(`gives the same ${difficulty} puzzle for the same seed`, () => {
      expect(generate(difficulty, seededRandom(9))).toEqual(
        generate(difficulty, seededRandom(9)),
      );
    });
  }
});
