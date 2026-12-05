import { describe, expect, it } from 'vitest';
import { puzzles } from './puzzles';
import { solvesByLogic } from './rules';

describe('Nonogram puzzle pack', () => {
  it.each(puzzles.map((puzzle) => [puzzle.name, puzzle] as const))(
    '%s is square, 5, 10 or 15 wide, and solvable by line logic alone',
    (_, puzzle) => {
      const size = puzzle.picture.length;

      expect([5, 10, 15]).toContain(size);
      expect(puzzle.picture.every((row) => row.length === size)).toBe(true);
      expect(solvesByLogic(puzzle.picture)).toBe(true);
    },
  );

  it('gives every puzzle its own id', () => {
    const ids = puzzles.map((puzzle) => puzzle.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});
