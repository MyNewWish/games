import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { fakeGame } from '../test/fake-games';
import { renderApp } from '../test/render-app';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openDirectly(game: ReturnType<typeof fakeGame>) {
  const view = renderApp([game.manifest], {
    path: `/games/${game.manifest.id}/`,
  });
  await screen.findByText(`${game.manifest.title} is running`);
  return view;
}

describe('about and credits', () => {
  it("shows the open game's controls and credit", async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = await openDirectly(game);
    const about = screen.getByRole('button', { name: 'About' });
    expect(about).toHaveAttribute('aria-pressed', 'false');

    await user.click(about);

    expect(about).toHaveAttribute('aria-pressed', 'true');
    const panel = screen.getByRole('dialog', { name: 'About Sit Cat' });
    expect(within(panel).getByText('Sit Cat description.')).toBeVisible();
    expect(within(panel).getByText('Tap Sit Cat.')).toBeVisible();
    expect(within(panel).getByText('Arrows move in Sit Cat.')).toBeVisible();
    expect(within(panel).getByText('Click Sit Cat.')).toBeVisible();
    expect(within(panel).getByText('Sit Cat Author')).toBeVisible();
    expect(within(panel).getByText('MIT')).toBeVisible();
    expect(
      within(panel).getByRole('link', { name: 'example.com/sit-cat' }),
    ).toHaveAttribute('href', 'https://example.com/sit-cat');
  });

  it('closes the panel with its close button, the About toggle or Escape', async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = await openDirectly(game);
    const about = screen.getByRole('button', { name: 'About' });

    await user.click(about);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(about).toHaveFocus();

    await user.click(about);
    await user.click(about);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(about);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('auto-pause', () => {
  it('pauses the game when the page is hidden and resumes it when it returns', async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    await openDirectly(game);

    setVisibility('visible');
    expect(game.instance.resume).not.toHaveBeenCalled();

    setVisibility('hidden');
    expect(game.instance.pause).toHaveBeenCalledTimes(1);
    expect(game.instance.resume).not.toHaveBeenCalled();

    setVisibility('visible');
    expect(game.instance.resume).toHaveBeenCalledTimes(1);
  });

  it('stops listening once the player leaves the game', async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = await openDirectly(game);
    await user.click(screen.getByRole('link', { name: 'Back to games' }));

    setVisibility('hidden');

    expect(game.instance.pause).not.toHaveBeenCalled();
  });
});

/** jsdom has no Fullscreen API; this adds a working one for one test. */
function fakeFullscreenApi() {
  let current: Element | null = null;
  const enter = (element: Element) => {
    current = element;
  };
  const changed = () => {
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };
  const define = (target: object, key: string, value: unknown) => {
    Object.defineProperty(target, key, {
      configurable: true,
      ...(value as object),
    });
  };
  define(document, 'fullscreenEnabled', { get: () => true });
  define(document, 'fullscreenElement', { get: () => current });
  define(document, 'exitFullscreen', {
    value: () => {
      current = null;
      return changed();
    },
  });
  define(HTMLElement.prototype, 'requestFullscreen', {
    value(this: HTMLElement) {
      enter(this);
      return changed();
    },
  });
  onTestFinished(() => {
    for (const key of [
      'fullscreenEnabled',
      'fullscreenElement',
      'exitFullscreen',
    ]) {
      Reflect.deleteProperty(document, key);
    }
    Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
  });
  return { element: () => current };
}

describe('fullscreen', () => {
  it('hides the toggle where the browser cannot go fullscreen', async () => {
    await openDirectly(fakeGame('sit-cat', 'Sit Cat'));

    expect(
      screen.queryByRole('button', { name: 'Fullscreen' }),
    ).not.toBeInTheDocument();
  });

  it('enters and leaves fullscreen from the top bar', async () => {
    const fullscreen = fakeFullscreenApi();
    const { user } = await openDirectly(fakeGame('sit-cat', 'Sit Cat'));
    const toggle = screen.getByRole('button', { name: 'Fullscreen' });

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(fullscreen.element()).toContainElement(
      screen.getByRole('main', { name: 'Game' }),
    );

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(fullscreen.element()).toBeNull();
  });
});

function holdPhone(orientation: 'portrait' | 'landscape') {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches:
      query.includes('(pointer: coarse)') &&
      query.includes(`(orientation: ${orientation})`),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
}

describe('rotate hint', () => {
  it('asks to rotate a phone held the wrong way, until the player plays anyway', async () => {
    holdPhone('portrait');
    const game = fakeGame('breakout', 'Breakout', {
      orientation: 'landscape',
    });
    const { user } = await openDirectly(game);

    expect(screen.getByText('Rotate your phone')).toBeInTheDocument();
    expect(
      screen.getByText('Breakout plays best in landscape.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Play anyway' }));
    expect(screen.queryByText('Rotate your phone')).not.toBeInTheDocument();
  });

  it('stays hidden when the phone is held the right way', async () => {
    holdPhone('landscape');
    await openDirectly(
      fakeGame('breakout', 'Breakout', { orientation: 'landscape' }),
    );

    expect(screen.queryByText('Rotate your phone')).not.toBeInTheDocument();
  });

  it('never shows for a game that plays in any orientation', async () => {
    holdPhone('portrait');
    await openDirectly(fakeGame('sit-cat', 'Sit Cat'));

    expect(screen.queryByText('Rotate your phone')).not.toBeInTheDocument();
  });
});
