import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SoundEffect } from '../platform';
import { fakeAudio } from '../test/fake-audio';
import { fakeGame, lastContext } from '../test/fake-games';
import { memoryStorage } from '../test/memory-storage';
import { renderApp } from '../test/render-app';

afterEach(() => {
  vi.restoreAllMocks();
});

const beep: SoundEffect = [{ frequency: 440, duration: 0.1 }];
const chord: SoundEffect = [
  { frequency: 440, duration: 0.2 },
  { wave: 'noise', lowpass: 300, duration: 0.2, delay: 0.1 },
];

type User = ReturnType<typeof renderApp>['user'];

async function openGame(user: User, title: string) {
  const grid = screen.getByRole('region', { name: 'All games' });
  await user.click(within(grid).getByRole('link', { name: new RegExp(title) }));
  await screen.findByText(`${title} is running`);
}

async function backToStore(user: User) {
  await user.click(screen.getByRole('link', { name: 'Back to games' }));
}

const muteButton = () => screen.getByRole('button', { name: 'Mute' });

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('game sound', () => {
  it('plays every note of a game sound effect', async () => {
    const audio = fakeAudio();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: audio.factory });
    await openGame(user, 'Sit Cat');

    lastContext(game).sound.play(chord);

    expect(audio.started()).toBe(2);
  });

  it('starts unmuted, and muting silences the game', async () => {
    const audio = fakeAudio();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: audio.factory });
    await openGame(user, 'Sit Cat');
    expect(muteButton()).toHaveAttribute('aria-pressed', 'false');

    await user.click(muteButton());
    lastContext(game).sound.play(beep);

    expect(muteButton()).toHaveAttribute('aria-pressed', 'true');
    expect(audio.started()).toBe(0);

    await user.click(muteButton());
    lastContext(game).sound.play(beep);

    expect(muteButton()).toHaveAttribute('aria-pressed', 'false');
    expect(audio.started()).toBe(1);
  });

  it('cuts off sound that is playing when the player mutes', async () => {
    const audio = fakeAudio();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: audio.factory });
    await openGame(user, 'Sit Cat');
    lastContext(game).sound.play(beep);

    await user.click(muteButton());

    expect(audio.cut()).toBe(1);
  });

  it('mutes every game, not just the one it was set in', async () => {
    const audio = fakeAudio();
    const cat = fakeGame('sit-cat', 'Sit Cat');
    const tiles = fakeGame('2048', '2048');
    const { user } = renderApp([cat.manifest, tiles.manifest], {
      audio: audio.factory,
    });

    await openGame(user, 'Sit Cat');
    await user.click(muteButton());
    await backToStore(user);
    await openGame(user, '2048');
    lastContext(tiles).sound.play(beep);

    expect(muteButton()).toHaveAttribute('aria-pressed', 'true');
    expect(audio.started()).toBe(0);
  });

  it('remembers mute after the page is reloaded', async () => {
    const { backend } = memoryStorage();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const first = renderApp([game.manifest], { storage: backend });
    await openGame(first.user, 'Sit Cat');
    await first.user.click(muteButton());
    first.unmount();

    const audio = fakeAudio();
    const second = renderApp([game.manifest], {
      storage: backend,
      audio: audio.factory,
    });
    await openGame(second.user, 'Sit Cat');
    lastContext(game).sound.play(beep);

    expect(muteButton()).toHaveAttribute('aria-pressed', 'true');
    expect(audio.started()).toBe(0);
  });

  it("keeps mute when a game's progress is reset", async () => {
    const { backend } = memoryStorage();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const first = renderApp([game.manifest], { storage: backend });
    await openGame(first.user, 'Sit Cat');
    await first.user.click(muteButton());

    await first.user.click(screen.getByRole('button', { name: 'About' }));
    await first.user.click(
      screen.getByRole('button', { name: 'Reset progress' }),
    );
    await first.user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Reset progress',
      }),
    );
    await screen.findByText('Sit Cat is running');
    expect(muteButton()).toHaveAttribute('aria-pressed', 'true');
    first.unmount();

    renderApp([game.manifest], { storage: backend, path: '/games/sit-cat/' });
    await screen.findByText('Sit Cat is running');
    expect(muteButton()).toHaveAttribute('aria-pressed', 'true');
  });

  it('stops the game sound when the player leaves the game', async () => {
    const audio = fakeAudio();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: audio.factory });
    await openGame(user, 'Sit Cat');
    const { sound } = lastContext(game);
    sound.play(beep);

    await backToStore(user);
    sound.play(beep);

    expect(audio.cut()).toBe(1);
    expect(audio.started()).toBe(1);
  });

  it('stops sound while the tab is hidden', async () => {
    const audio = fakeAudio();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: audio.factory });
    await openGame(user, 'Sit Cat');
    setVisibility('visible');
    lastContext(game).sound.play(beep);

    setVisibility('hidden');
    lastContext(game).sound.play(beep);

    expect(audio.cut()).toBe(1);
    expect(audio.started()).toBe(1);

    setVisibility('visible');
    lastContext(game).sound.play(beep);
    expect(audio.started()).toBe(2);
  });

  it('never creates audio on the store page', async () => {
    const audio = fakeAudio();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: audio.factory });

    await user.type(
      screen.getByRole('searchbox', { name: 'Search games' }),
      'cat',
    );

    expect(audio.contexts()).toBe(0);
  });

  it('keeps games playable where the browser has no Web Audio', async () => {
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: () => undefined });
    await openGame(user, 'Sit Cat');

    expect(() => {
      lastContext(game).sound.play(beep);
    }).not.toThrow();
    await user.click(muteButton());
    expect(muteButton()).toHaveAttribute('aria-pressed', 'true');
  });

  it('skips notes it cannot play instead of breaking the game', async () => {
    const audio = fakeAudio();
    const game = fakeGame('sit-cat', 'Sit Cat');
    const { user } = renderApp([game.manifest], { audio: audio.factory });
    await openGame(user, 'Sit Cat');

    lastContext(game).sound.play([
      { frequency: Number.NaN, duration: 0.1 },
      { frequency: 440, duration: 0 },
      { frequency: 440, duration: 0.1, volume: 0 },
    ]);

    expect(audio.started()).toBe(1);
  });
});
