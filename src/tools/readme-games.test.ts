import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import { games } from '../store/registry';
import { gamesTable, withGamesTable } from './readme-games';
import { siteOrigin } from './site';

const game2048 = {
  id: '2048',
  title: '2048',
  description: 'Slide the tiles and join equal numbers to reach the 2048 tile.',
  tags: ['Puzzle', 'Numbers'],
  credit: {
    author: 'Gabriele Cirulli',
    sourceUrl: 'https://github.com/gabrielecirulli/2048',
    license: 'MIT',
  },
};

describe('gamesTable', () => {
  it('lists each game with its play link, description, tags, author and license', () => {
    expect(gamesTable([game2048], 'https://games.mynewwish.com')).toBe(
      [
        '| Game | Description | Tags | Original author | License |',
        '| --- | --- | --- | --- | --- |',
        '| [2048](https://games.mynewwish.com/2048/) | Slide the tiles and join equal numbers to reach the 2048 tile. | Puzzle, Numbers | [Gabriele Cirulli](https://github.com/gabrielecirulli/2048) | MIT |',
      ].join('\n'),
    );
  });

  it('escapes pipes so a description cannot break the table', () => {
    const table = gamesTable(
      [{ ...game2048, description: 'Left | right' }],
      'https://games.mynewwish.com',
    );

    expect(table).toContain('| Left \\| right |');
  });
});

describe('withGamesTable', () => {
  it('replaces only the text between the games markers', () => {
    const before = [
      '# Title',
      '<!-- games:start -->',
      'old table',
      '<!-- games:end -->',
      'Footer',
    ].join('\n');

    expect(withGamesTable(before, 'new table')).toBe(
      [
        '# Title',
        '<!-- games:start -->',
        'new table',
        '<!-- games:end -->',
        'Footer',
      ].join('\n'),
    );
  });

  it('fails when the README has no games markers', () => {
    expect(() => withGamesTable('# Title', 'table')).toThrow(/games:start/);
  });
});

describe('README.md', () => {
  it('lists every game in the repo (run `pnpm readme` to update it)', () => {
    const committed = readme.replaceAll('\r\n', '\n');

    expect(committed).toBe(
      withGamesTable(committed, gamesTable(games, siteOrigin)),
    );
  });
});
