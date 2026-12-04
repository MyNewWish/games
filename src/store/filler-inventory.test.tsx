import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeGame } from '../test/fake-games';
import { renderApp } from '../test/render-app';

const sitCat = fakeGame('sit-cat', 'Sit Cat', { tags: ['Casual'] });

const gridLinks = () =>
  within(screen.getByRole('region', { name: 'All games' })).getAllByRole(
    'link',
  );

function screenSize(width: number, height: number) {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('filler inventory', () => {
  it('repeats Sit Cat to fill about three phone screens when it is the only game', () => {
    // 375×812 phone: 2 columns of ~166px cards, ~248px per row, so 10 rows
    // cover three 812px screens.
    screenSize(375, 812);

    renderApp([sitCat.manifest]);

    const links = gridLinks();
    expect(links).toHaveLength(20);
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/games/sit-cat/');
    }
  });

  it('fills about three desktop screens too', () => {
    // 1440×900 desktop: 4 columns of ~281px cards, ~351px per row, so 8 rows
    // cover three 900px screens.
    screenSize(1440, 900);

    renderApp([sitCat.manifest]);

    expect(gridLinks()).toHaveLength(32);
  });

  it('opens Sit Cat from any filler card', async () => {
    screenSize(375, 812);
    const { user } = renderApp([sitCat.manifest]);

    await user.click(gridLinks().at(-1) as HTMLElement);

    expect(await screen.findByText('Sit Cat is running')).toBeInTheDocument();
  });

  it('shows Sit Cat once when the store is searched or filtered by tag', async () => {
    const { user } = renderApp([sitCat.manifest]);

    await user.type(
      screen.getByRole('searchbox', { name: 'Search games' }),
      'cat',
    );
    expect(gridLinks()).toHaveLength(1);

    await user.clear(screen.getByRole('searchbox', { name: 'Search games' }));
    await user.click(screen.getByRole('button', { name: 'Casual' }));
    expect(gridLinks()).toHaveLength(1);
  });

  it('lists Sit Cat once under recently played', async () => {
    const first = renderApp([sitCat.manifest]);
    await first.user.click(gridLinks()[0] as HTMLElement);
    await screen.findByText('Sit Cat is running');
    await first.user.click(screen.getByRole('link', { name: 'Back to games' }));

    const recent = screen.getByRole('region', { name: 'Recently played' });
    expect(within(recent).getAllByRole('link')).toHaveLength(1);
  });

  it('shows the real inventory once any other game is registered', () => {
    screenSize(375, 812);
    const other = fakeGame('2048', '2048');

    renderApp([sitCat.manifest, other.manifest]);

    expect(gridLinks().map((link) => link.getAttribute('href'))).toEqual([
      '/games/sit-cat/',
      '/games/2048/',
    ]);
  });
});
