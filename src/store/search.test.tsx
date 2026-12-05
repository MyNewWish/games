import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeGame } from '../test/fake-games';
import { renderApp } from '../test/render-app';

const catalogue = [
  fakeGame('sit-cat', 'Sit Cat', {
    description: 'Pet a sitting cat and see what it does next.',
    tags: ['Casual', 'Relaxing'],
  }),
  fakeGame('2048', '2048', {
    description: 'Slide numbered tiles and merge them.',
    tags: ['Puzzle', 'Numbers'],
  }),
  fakeGame('sudoku', 'Sudoku', {
    description: 'Fill the grid so every row holds 1 to 9.',
    tags: ['Puzzle', 'Logic'],
  }),
  fakeGame('snake', 'Snake', {
    description: 'Eat, grow longer, and never bite your tail.',
    tags: ['Arcade'],
  }),
].map((g) => g.manifest);

const shownTitles = () => {
  const grid = screen.queryByRole('region', { name: 'All games' });
  if (!grid) return [];
  return within(grid)
    .getAllByRole('link')
    .map((card) => card.querySelector('span > span')?.textContent);
};

const searchBox = () => screen.getByRole('searchbox', { name: 'Search games' });
const chip = (name: string) => screen.getByRole('button', { name });

describe('search', () => {
  it('filters cards live as the player types, matching title, description and tags', async () => {
    const { user } = renderApp(catalogue);
    expect(shownTitles()).toEqual(['Sit Cat', '2048', 'Sudoku', 'Snake']);

    await user.type(searchBox(), 'sudo');
    expect(shownTitles()).toEqual(['Sudoku']);

    await user.clear(searchBox());
    await user.type(searchBox(), 'tiles');
    expect(shownTitles()).toEqual(['2048']);

    await user.clear(searchBox());
    await user.type(searchBox(), 'arcade');
    expect(shownTitles()).toEqual(['Snake']);
  });

  it('ignores case and extra spaces', async () => {
    const { user } = renderApp(catalogue);

    await user.type(searchBox(), '   SIT    cat  ');

    expect(shownTitles()).toEqual(['Sit Cat']);
  });
});

describe('tag chips', () => {
  it('offers All plus every tag, most used first', () => {
    renderApp(catalogue);

    const chips = within(
      screen.getByRole('group', { name: 'Filter by tag' }),
    ).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual([
      'All',
      'Puzzle',
      'Arcade',
      'Casual',
      'Logic',
      'Numbers',
      'Relaxing',
    ]);
    expect(chip('All')).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters by the chosen tag and combines it with the search', async () => {
    const { user } = renderApp(catalogue);

    await user.click(chip('Puzzle'));
    expect(chip('Puzzle')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('All')).toHaveAttribute('aria-pressed', 'false');
    expect(shownTitles()).toEqual(['2048', 'Sudoku']);

    await user.type(searchBox(), 'grid');
    expect(shownTitles()).toEqual(['Sudoku']);

    await user.click(chip('All'));
    expect(shownTitles()).toEqual(['Sudoku']);
  });

  it('is hidden when the store has no games', () => {
    renderApp([]);

    expect(
      screen.queryByRole('group', { name: 'Filter by tag' }),
    ).not.toBeInTheDocument();
  });
});

describe('no results', () => {
  it('says so, and one action clears both search and tag', async () => {
    const { user } = renderApp(catalogue);
    await user.click(chip('Arcade'));
    await user.type(searchBox(), 'chess');

    expect(shownTitles()).toEqual([]);
    expect(screen.getByRole('status')).toHaveTextContent('No games found');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(shownTitles()).toEqual(['Sit Cat', '2048', 'Sudoku', 'Snake']);
    expect(searchBox()).toHaveValue('');
    expect(searchBox()).toHaveFocus();
    expect(chip('All')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('keyboard', () => {
  it('reaches and operates search, chips and cards with the keyboard alone', async () => {
    const { user } = renderApp(catalogue);

    await user.tab(); // wordmark
    await user.tab();
    expect(
      screen.getByRole('link', { name: 'Source on GitHub' }),
    ).toHaveFocus();
    await user.tab();
    expect(searchBox()).toHaveFocus();
    await user.keyboard('2048');
    await user.tab();
    expect(chip('All')).toHaveFocus();
    await user.tab();
    expect(chip('Puzzle')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(chip('Puzzle')).toHaveAttribute('aria-pressed', 'true');

    for (let i = 0; i < 6; i++) await user.tab();
    const card = screen.getByRole('link', { name: /2048/ });
    expect(card).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText('2048 is running')).toBeInTheDocument();
  });
});
