import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { fakeGame } from './test/fake-games';

const base = '/games/';

function openAt(path: string) {
  window.history.pushState(null, '', path);
}

beforeEach(() => {
  openAt(base);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('store', () => {
  it('shows the store heading and an empty state when no games are registered', () => {
    render(<App games={[]} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Games' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No games yet. Check back soon!'),
    ).toBeInTheDocument();
  });

  it('links to the source code on GitHub from the header', () => {
    render(<App games={[]} />);

    expect(
      within(screen.getByRole('banner')).getByRole('link', {
        name: 'Source on GitHub',
      }),
    ).toHaveAttribute('href', 'https://github.com/MyNewWish/games');
  });

  it('links to the source code on GitHub from the not-found page', () => {
    openAt(`${base}no-such-game/`);

    render(<App games={[]} />);

    expect(
      within(screen.getByRole('banner')).getByRole('link', {
        name: 'Source on GitHub',
      }),
    ).toHaveAttribute('href', 'https://github.com/MyNewWish/games');
  });

  it('shows a card per registered game linking to its page', () => {
    const games = [fakeGame('sit-cat', 'Sit Cat'), fakeGame('2048', '2048')];

    render(<App games={games.map((g) => g.manifest)} />);

    const grid = screen.getByRole('region', { name: 'All games' });
    const links = within(grid).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(within(grid).getByRole('link', { name: /Sit Cat/ })).toHaveAttribute(
      'href',
      '/games/sit-cat/',
    );
    expect(within(grid).getByText('2048 description.')).toBeInTheDocument();
    expect(
      screen.queryByText('No games yet. Check back soon!'),
    ).not.toBeInTheDocument();
  });

  it('shows the poster when a game has no preview clip', () => {
    const game = fakeGame('still', 'Still', {
      preview: { poster: '/still.png' },
    });

    render(<App games={[game.manifest]} />);

    expect(
      screen.getByRole('img', { name: 'Still gameplay preview' }),
    ).toHaveAttribute('src', '/still.png');
  });

  it('plays the preview clip only while the card is on screen', () => {
    const observers: { callback: IntersectionObserverCallback }[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          observers.push({ callback });
        }
        observe() {}
        disconnect() {}
      },
    );
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue();
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockReturnValue();
    const game = fakeGame('clip', 'Clip', {
      preview: {
        poster: '/clip.png',
        video: { webm: '/clip.webm', mp4: '/clip.mp4' },
      },
    });

    render(<App games={[game.manifest]} />);

    const video = screen.getByLabelText('Clip gameplay preview');
    expect(video).toHaveAttribute('poster', '/clip.png');

    const visibility = (isIntersecting: boolean) => {
      observers[0]?.callback(
        [{ isIntersecting } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    };
    visibility(true);
    expect(play).toHaveBeenCalledTimes(1);
    visibility(false);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('shows only the poster when the player prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    const game = fakeGame('calm', 'Calm', {
      preview: { poster: '/calm.png', video: { webm: '/calm.webm' } },
    });

    render(<App games={[game.manifest]} />);

    expect(
      screen.getByRole('img', { name: 'Calm gameplay preview' }),
    ).toHaveAttribute('src', '/calm.png');
  });
});

describe('play page', () => {
  it('opens a game from its card and mounts it in the game area', async () => {
    const user = userEvent.setup();
    const game = fakeGame('sit-cat', 'Sit Cat');
    render(<App games={[game.manifest]} />);

    await user.click(
      screen.getAllByRole('link', { name: /Sit Cat/ })[0] as HTMLElement,
    );

    expect(window.location.pathname).toBe('/games/sit-cat/');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Sit Cat' }),
    ).toBeInTheDocument();
    const area = screen.getByRole('main', { name: 'Game' });
    expect(
      await within(area).findByText('Sit Cat is running'),
    ).toBeInTheDocument();
    expect(game.mount).toHaveBeenCalledTimes(1);
    expect(game.mount.mock.calls[0]?.[1]).toMatchObject({ gameId: 'sit-cat' });
  });

  it('mounts a game opened directly by its URL', async () => {
    const game = fakeGame('2048', '2048');
    openAt('/games/2048/');

    render(<App games={[game.manifest]} />);

    expect(await screen.findByText('2048 is running')).toBeInTheDocument();
  });

  it('goes back to the store and unmounts the game', async () => {
    const user = userEvent.setup();
    const game = fakeGame('sit-cat', 'Sit Cat');
    openAt('/games/sit-cat/');
    render(<App games={[game.manifest]} />);
    await screen.findByText('Sit Cat is running');

    await user.click(screen.getByRole('link', { name: 'Back to games' }));

    expect(window.location.pathname).toBe('/games/');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Games' }),
    ).toBeInTheDocument();
    expect(game.instance.unmount).toHaveBeenCalledTimes(1);
  });

  it('returns to the store with the browser back button', async () => {
    const user = userEvent.setup();
    const game = fakeGame('sit-cat', 'Sit Cat');
    render(<App games={[game.manifest]} />);
    await user.click(
      screen.getAllByRole('link', { name: /Sit Cat/ })[0] as HTMLElement,
    );
    await screen.findByText('Sit Cat is running');

    act(() => {
      window.history.back();
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Games' }),
    ).toBeInTheDocument();
    expect(game.instance.unmount).toHaveBeenCalledTimes(1);
  });

  it('restarts the game from the top bar', async () => {
    const user = userEvent.setup();
    const game = fakeGame('sit-cat', 'Sit Cat');
    openAt('/games/sit-cat/');
    render(<App games={[game.manifest]} />);
    await screen.findByText('Sit Cat is running');

    await user.click(screen.getByRole('button', { name: 'Restart' }));

    expect(game.instance.restart).toHaveBeenCalledTimes(1);
  });

  it('shows a not-found page with a way back for an unknown game', async () => {
    const user = userEvent.setup();
    openAt('/games/no-such-game/');
    render(<App games={[fakeGame('sit-cat', 'Sit Cat').manifest]} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Game not found' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Back to games' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Games' }),
    ).toBeInTheDocument();
  });

  it('shows the not-found page for a malformed game URL', () => {
    openAt('/games/%E0/');
    render(<App games={[fakeGame('sit-cat', 'Sit Cat').manifest]} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Game not found' }),
    ).toBeInTheDocument();
  });

  it('tells the player when a game fails to load', async () => {
    openAt('/games/broken/');

    render(
      <App
        games={[fakeGame('broken', 'Broken', { loadFails: true }).manifest]}
      />,
    );

    expect(
      await screen.findByText('This game failed to load. Try again later.'),
    ).toBeInTheDocument();
  });

  it('names the browser tab after the open game', async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    openAt('/games/sit-cat/');

    render(<App games={[game.manifest]} />);

    await screen.findByText('Sit Cat is running');
    expect(document.title).toBe('Sit Cat · mynewwish games');
  });
});
