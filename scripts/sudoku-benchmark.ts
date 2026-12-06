/**
 * Benchmarks existing Sudoku generators against our own solver and grader
 * (src/games/sudoku): speed, uniqueness, honest difficulty and bundle size.
 * The libraries are dev dependencies for this script only; no game code
 * imports them.
 *
 * Usage: pnpm sudoku-benchmark [puzzles per library and difficulty, default 30]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { build } from 'vite';
import { generate } from '../src/games/sudoku/generator.ts';
import { grade, type Tier } from '../src/games/sudoku/grader.ts';
import { countSolutions, type Grid } from '../src/games/sudoku/solver.ts';

type Level = 'easy' | 'medium' | 'hard';
const levels: readonly Level[] = ['easy', 'medium', 'hard'];

interface Library {
  readonly name: string;
  /** Code whose minified, gzipped bundle is measured. */
  readonly entry: string;
  /** Generates one puzzle at a level, in any of the libraries' formats. */
  readonly generate: (level: Level) => unknown;
}

// sudoku-core rates L1–L10 by its hardest technique; these are the closest
// matches to our tiers (L3 singles, L5 pointing + naked pair, L6 hidden
// pair, triples/quads, X-Wing, Swordfish).
const sudokuCoreLevels = { easy: 'L3', medium: 'L5', hard: 'L6' } as const;

const libraries: readonly Library[] = [
  {
    name: 'sudoku-gen',
    entry: "export { getSudoku } from 'sudoku-gen';",
    generate: async (level) =>
      (await import('sudoku-gen')).getSudoku(level).puzzle,
  },
  {
    name: 'sudoku-core',
    entry: "export { generate } from 'sudoku-core';",
    generate: async (level) =>
      (await import('sudoku-core')).generate(sudokuCoreLevels[level]),
  },
  {
    name: '@luckyfoxdesign/sudoku-generator',
    entry: "export { generateSudoku } from '@luckyfoxdesign/sudoku-generator';",
    generate: async (level) =>
      (await import('@luckyfoxdesign/sudoku-generator')).generateSudoku(level)
        .puzzle,
  },
  {
    name: 'sudoku-toolbox',
    entry: "export { generateSudoku } from 'sudoku-toolbox';",
    generate: async (level) =>
      (await import('sudoku-toolbox')).generateSudoku(level).puzzle,
  },
  {
    name: 'ours (src/games/sudoku)',
    entry: `export { generate } from ${JSON.stringify(
      join(import.meta.dirname, '..', 'src', 'games', 'sudoku', 'generator.ts')
        .split('\\')
        .join('/'),
    )};`,
    generate: (level) => generate(level).givens,
  },
];

/** Reads a puzzle as a string, a flat array or rows; anything not 1–9 is empty. */
function toGrid(puzzle: unknown): Grid {
  const cells: unknown[] =
    typeof puzzle === 'string'
      ? puzzle.split('')
      : Array.isArray(puzzle)
        ? (puzzle as unknown[]).flat()
        : [];
  if (cells.length !== 81) throw new Error('puzzle is not 81 cells');
  return cells.map((cell) => {
    const digit = Number(cell);
    return Number.isInteger(digit) && digit >= 1 && digit <= 9 ? digit : 0;
  });
}

/** Minified and gzipped size of `entry` with its dependencies, in bytes. */
async function gzippedSize(entry: string): Promise<number> {
  const dir = join(import.meta.dirname, '..', 'node_modules', '.tmp');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'sudoku-benchmark-entry.js');
  writeFileSync(file, entry);
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: true,
      lib: { entry: file, formats: ['es'], fileName: 'bundle' },
    },
  });
  const results = Array.isArray(output) ? output : [output];
  let code = '';
  for (const result of results) {
    if (!('output' in result)) continue;
    for (const chunk of result.output) {
      if (chunk.type === 'chunk') code += chunk.code;
    }
  }
  return gzipSync(code).length;
}

interface Row {
  readonly library: string;
  readonly level: Level;
  readonly averageMs: number;
  readonly worstMs: number;
  readonly unique: number;
  readonly tiers: Readonly<Record<Tier | 'ungradable', number>>;
}

async function measure(
  library: Library,
  level: Level,
  count: number,
): Promise<Row> {
  await library.generate(level); // warm-up, not counted
  const times: number[] = [];
  let unique = 0;
  const tiers = { easy: 0, medium: 0, hard: 0, ungradable: 0 };
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    const puzzle = await library.generate(level);
    times.push(performance.now() - start);
    const grid = toGrid(puzzle);
    if (countSolutions(grid) === 1) unique++;
    tiers[grade(grid)]++;
  }
  return {
    library: library.name,
    level,
    averageMs: times.reduce((sum, ms) => sum + ms, 0) / count,
    worstMs: Math.max(...times),
    unique: unique / count,
    tiers,
  };
}

const count = Number(process.argv[2] ?? 30);
if (!Number.isInteger(count) || count < 1) {
  throw new Error('Puzzle count must be a positive whole number.');
}

const percent = (share: number) => `${String(Math.round(share * 100))}%`;
const lines = [
  `Sudoku generator benchmark: ${String(count)} puzzles per library and level (Node ${process.version}).`,
  '',
  '| Library | Level | Avg ms | Worst ms | Unique | Our grade: easy / medium / hard / ungradable | Min+gzip |',
  '| --- | --- | ---: | ---: | ---: | --- | ---: |',
];
for (const library of libraries) {
  const size = `${((await gzippedSize(library.entry)) / 1024).toFixed(1)} KB`;
  for (const level of levels) {
    const row = await measure(library, level, count);
    const tiers = [
      row.tiers.easy,
      row.tiers.medium,
      row.tiers.hard,
      row.tiers.ungradable,
    ]
      .map((n) => percent(n / count))
      .join(' / ');
    lines.push(
      `| ${row.library} | ${level} | ${row.averageMs.toFixed(1)} | ${row.worstMs.toFixed(1)} | ${percent(row.unique)} | ${tiers} | ${level === 'easy' ? size : ''} |`,
    );
  }
}
lines.push(
  '',
  'Not benchmarked: acrazypie/sudoku.js (the speed baseline) is not published on npm.',
  `sudoku-core levels: easy = ${sudokuCoreLevels.easy}, medium = ${sudokuCoreLevels.medium}, hard = ${sudokuCoreLevels.hard}.`,
);
console.log(lines.join('\n'));
