import { describe, expect, it } from 'vitest';
import { emptyStats, readStats, recordDrop, recordSolve } from './stats';

describe('recordSolve', () => {
  it('counts solves per difficulty', () => {
    let stats = emptyStats();
    stats = recordSolve(stats, 'hard').stats;
    stats = recordSolve(stats, 'hard').stats;
    stats = recordSolve(stats, 'easy').stats;
    expect(stats).toEqual({
      easy: { solved: 1, dropped: 0 },
      medium: { solved: 0, dropped: 0 },
      hard: { solved: 2, dropped: 0 },
    });
  });

  it('reports a milestone every 5 solves in total, and a big one every 25', () => {
    const milestones: string[] = [];
    let stats = emptyStats();
    const levels = ['easy', 'medium', 'hard'] as const;
    for (let solve = 1; solve <= 50; solve += 1) {
      const result = recordSolve(stats, levels[solve % 3] ?? 'easy');
      stats = result.stats;
      if (result.milestone) {
        milestones.push(
          `${String(result.milestone.solved)} ${result.milestone.kind}`,
        );
      }
    }
    expect(milestones).toEqual([
      '5 normal',
      '10 normal',
      '15 normal',
      '20 normal',
      '25 big',
      '30 normal',
      '35 normal',
      '40 normal',
      '45 normal',
      '50 big',
    ]);
  });

  it('counts drops toward nothing: the milestone is solves only', () => {
    let stats = emptyStats();
    for (let drop = 0; drop < 4; drop += 1) {
      stats = recordDrop(stats, 'easy', true);
    }
    for (let solve = 0; solve < 4; solve += 1) {
      stats = recordSolve(stats, 'easy').stats;
    }
    expect(recordSolve(stats, 'hard').milestone).toEqual({
      solved: 5,
      kind: 'normal',
    });
  });
});

describe('milestones from saved stats', () => {
  const saved = (easy: number, medium: number, hard: number) =>
    readStats({
      easy: { solved: easy, dropped: 2 },
      medium: { solved: medium, dropped: 0 },
      hard: { solved: hard, dropped: 1 },
    });

  it('reports a big milestone when a saved total of 24 reaches 25', () => {
    expect(recordSolve(saved(10, 9, 5), 'medium').milestone).toEqual({
      solved: 25,
      kind: 'big',
    });
  });

  it('reports a normal milestone at 15 and none at 14 or 16', () => {
    expect(recordSolve(saved(7, 7, 0), 'hard').milestone).toEqual({
      solved: 15,
      kind: 'normal',
    });
    expect(recordSolve(saved(6, 7, 0), 'hard').milestone).toBeUndefined();
    expect(recordSolve(saved(8, 7, 0), 'hard').milestone).toBeUndefined();
  });
});

describe('recordDrop', () => {
  it('counts a replaced puzzle the player moved in as dropped, per difficulty', () => {
    let stats = emptyStats();
    stats = recordDrop(stats, 'medium', true);
    stats = recordDrop(stats, 'medium', true);
    stats = recordDrop(stats, 'easy', true);
    expect(stats).toEqual({
      easy: { solved: 0, dropped: 1 },
      medium: { solved: 0, dropped: 2 },
      hard: { solved: 0, dropped: 0 },
    });
  });

  it("doesn't count an untouched puzzle that is replaced", () => {
    const stats = recordDrop(emptyStats(), 'hard', false);
    expect(stats).toEqual(emptyStats());
  });
});

describe('readStats', () => {
  it('reads back saved stats', () => {
    const saved: unknown = JSON.parse(
      JSON.stringify(
        recordDrop(recordSolve(emptyStats(), 'medium').stats, 'hard', true),
      ),
    );
    expect(readStats(saved)).toEqual({
      easy: { solved: 0, dropped: 0 },
      medium: { solved: 1, dropped: 0 },
      hard: { solved: 0, dropped: 1 },
    });
  });

  it('starts from zero for missing or damaged data, keeping what is valid', () => {
    expect(readStats(undefined)).toEqual(emptyStats());
    expect(readStats('stats')).toEqual(emptyStats());
    expect(
      readStats({
        easy: { solved: 3, dropped: -1 },
        medium: { solved: 1.5, dropped: '2' },
        hard: null,
      }),
    ).toEqual({
      easy: { solved: 3, dropped: 0 },
      medium: { solved: 0, dropped: 0 },
      hard: { solved: 0, dropped: 0 },
    });
  });
});
