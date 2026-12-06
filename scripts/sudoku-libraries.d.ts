// @luckyfoxdesign/sudoku-generator ships no types; this covers what
// scripts/sudoku-benchmark.ts uses.
declare module '@luckyfoxdesign/sudoku-generator' {
  export function generateSudoku(
    difficulty?: 'easy' | 'medium' | 'hard' | 'expert',
  ): {
    puzzle: number[][];
    solution: number[][];
    difficulty: string;
    score: number;
  };
}
