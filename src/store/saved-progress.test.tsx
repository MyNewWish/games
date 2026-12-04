import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeGame, lastContext } from '../test/fake-games';
import { memoryStorage, throwingStorage } from '../test/memory-storage';
import { renderApp } from '../test/render-app';

async function openGame(
  user: ReturnType<typeof renderApp>['user'],
  title: string,
) {
  const grid = screen.getByRole('region', { name: 'All games' });
  // A lone Sit Cat is repeated as filler; any of its cards opens it.
  const cards = within(grid).getAllByRole('link', { name: new RegExp(title) });
  await user.click(cards[0] as HTMLElement);
  await screen.findByText(`${title} is running`);
}

async function backToStore(user: ReturnType<typeof renderApp>['user']) {
  await user.click(screen.getByRole('link', { name: 'Back to games' }));
}

describe('saved progress', () => {
  it("keeps a game's saved data after leaving and reopening it", async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest]);

    await openGame(user, 'Sit Cat');
    lastContext(game).storage.set('pets', 12);
    lastContext(game).storage.set('settings', { sound: false });
    await backToStore(user);
    await openGame(user, 'Sit Cat');

    expect(lastContext(game).storage.get('pets')).toBe(12);
    expect(lastContext(game).storage.get('settings')).toEqual({
      sound: false,
    });
  });

  it("never lets two games' saved data collide", async () => {
    const cat = fakeGame('sit-cat', 'Sit Cat');
    const tiles = fakeGame('2048', '2048');
    const { user } = renderApp([cat.manifest, tiles.manifest]);

    await openGame(user, 'Sit Cat');
    lastContext(cat).storage.set('best', 7);
    await backToStore(user);
    await openGame(user, '2048');
    expect(lastContext(tiles).storage.get('best')).toBeUndefined();
    lastContext(tiles).storage.set('best', 2048);
    lastContext(tiles).storage.clear();
    await backToStore(user);
    await openGame(user, 'Sit Cat');

    expect(lastContext(cat).storage.get('best')).toBe(7);
  });

  it('migrates data saved under an older schema version', async () => {
    const v1 = fakeGame('2048', '2048', { storage: { version: 1 } });
    const { backend } = memoryStorage();
    const first = renderApp([v1.manifest], { storage: backend });
    await openGame(first.user, '2048');
    lastContext(v1).storage.set('score', 120);
    first.unmount();

    const seen: unknown[] = [];
    const v2 = fakeGame('2048', '2048', {
      storage: {
        version: 2,
        migrate: (saved, fromVersion) => {
          seen.push(saved, fromVersion);
          return { best: { score: saved.score as number } };
        },
      },
    });
    const second = renderApp([v2.manifest], { storage: backend });
    await openGame(second.user, '2048');

    expect(seen).toEqual([{ score: 120 }, 1]);
    expect(lastContext(v2).storage.get('best')).toEqual({ score: 120 });
    expect(lastContext(v2).storage.get('score')).toBeUndefined();
  });

  it('discards data saved under another schema version when the game cannot migrate it', async () => {
    const v1 = fakeGame('2048', '2048', { storage: { version: 1 } });
    const { backend } = memoryStorage();
    const first = renderApp([v1.manifest], { storage: backend });
    await openGame(first.user, '2048');
    lastContext(v1).storage.set('score', 120);
    first.unmount();

    const v2 = fakeGame('2048', '2048', { storage: { version: 2 } });
    const second = renderApp([v2.manifest], { storage: backend });
    await openGame(second.user, '2048');

    expect(lastContext(v2).storage.get('score')).toBeUndefined();
  });

  it('keeps playing and saving for the session when browser storage throws', async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { storage: throwingStorage() });

    await openGame(user, 'Sit Cat');
    lastContext(game).storage.set('pets', 3);
    await backToStore(user);
    await openGame(user, 'Sit Cat');

    expect(screen.getByText('Sit Cat is running')).toBeInTheDocument();
    expect(lastContext(game).storage.get('pets')).toBe(3);
  });

  it('resets only the open game, and only after the player confirms', async () => {
    const cat = fakeGame('sit-cat', 'Sit Cat');
    const tiles = fakeGame('2048', '2048');
    const { user } = renderApp([cat.manifest, tiles.manifest]);
    await openGame(user, '2048');
    lastContext(tiles).storage.set('best', 2048);
    await backToStore(user);
    await openGame(user, 'Sit Cat');
    lastContext(cat).storage.set('pets', 12);

    await user.click(screen.getByRole('button', { name: 'About' }));
    await user.click(screen.getByRole('button', { name: 'Reset progress' }));
    const confirm = screen.getByRole('alertdialog', {
      name: 'Reset Sit Cat progress?',
    });
    expect(confirm).toHaveTextContent(
      "This clears your saved progress for Sit Cat on this device. It can't be undone.",
    );
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(lastContext(cat).storage.get('pets')).toBe(12);

    await user.click(screen.getByRole('button', { name: 'About' }));
    await user.click(screen.getByRole('button', { name: 'Reset progress' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reset progress',
      }),
    );

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    // The game starts over from no saved data.
    await screen.findByText('Sit Cat is running');
    expect(cat.instance.unmount).toHaveBeenCalledTimes(1);
    expect(cat.mount).toHaveBeenCalledTimes(2);
    expect(lastContext(cat).storage.get('pets')).toBeUndefined();
    await backToStore(user);
    await openGame(user, '2048');
    expect(lastContext(tiles).storage.get('best')).toBe(2048);
  });

  it('keeps the reset even when the game saves as it unmounts', async () => {
    const seenOnMount: unknown[] = [];
    const game = fakeGame('sit-cat', 'Sit Cat', {
      // Keeps whatever it finds, so stray data would survive an upgrade.
      storage: { version: 1, migrate: (saved) => ({ ...saved }) as never },
      onMount: (_container, ctx) => {
        seenOnMount.push(ctx.storage.get('pets'));
        ctx.storage.set('pets', 12);
      },
    });
    game.instance.unmount.mockImplementation(() => {
      lastContext(game).storage.set('pets', 99);
    });
    const { user } = renderApp([game.manifest]);
    await openGame(user, 'Sit Cat');

    await user.click(screen.getByRole('button', { name: 'About' }));
    await user.click(screen.getByRole('button', { name: 'Reset progress' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reset progress',
      }),
    );
    await screen.findByText('Sit Cat is running');

    expect(seenOnMount).toEqual([undefined, undefined]);
  });

  it('closes the reset confirmation with Escape without resetting', async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest]);
    await openGame(user, 'Sit Cat');
    lastContext(game).storage.set('pets', 1);

    await user.click(screen.getByRole('button', { name: 'About' }));
    await user.click(screen.getByRole('button', { name: 'Reset progress' }));
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(lastContext(game).storage.get('pets')).toBe(1);
  });
});

describe('recently played', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const recentRow = () =>
    screen.queryByRole('region', { name: 'Recently played' });

  it('is hidden until a game has been played', () => {
    renderApp([fakeGame('sit-cat', 'Sit Cat').manifest]);

    expect(recentRow()).not.toBeInTheDocument();
  });

  it('lists played games, most recent first, with when they were played', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 3, 20, 0));
    const games = [
      fakeGame('sit-cat', 'Sit Cat'),
      fakeGame('2048', '2048'),
      fakeGame('snake', 'Snake'),
    ];
    const { user } = renderApp(games.map((g) => g.manifest));

    await openGame(user, 'Sit Cat');
    await backToStore(user);
    vi.setSystemTime(new Date(2026, 11, 4, 9, 0));
    await openGame(user, '2048');
    await backToStore(user);

    const row = recentRow();
    expect(row).toBeInTheDocument();
    const links = within(row as HTMLElement).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      '2048Played today',
      'Sit CatPlayed yesterday',
    ]);
    expect(links[1]).toHaveAttribute('href', '/games/sit-cat/');

    await user.click(links[1] as HTMLElement);
    await screen.findByText('Sit Cat is running');
    await backToStore(user);
    expect(
      within(recentRow() as HTMLElement)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Sit CatPlayed today', '2048Played today']);
  });

  it('skips games that are no longer in the store', async () => {
    const { backend } = memoryStorage();
    const gone = fakeGame('gone', 'Gone Game');
    const first = renderApp([gone.manifest], { storage: backend });
    await openGame(first.user, 'Gone Game');
    first.unmount();

    renderApp([fakeGame('sit-cat', 'Sit Cat').manifest], { storage: backend });

    expect(recentRow()).not.toBeInTheDocument();
  });
});
