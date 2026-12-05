import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeGame } from '../test/fake-games';
import { renderApp } from '../test/render-app';
import type { GameContext, PointerPoint } from './index';

/** Opens a fake game that wires up the input kit in `setup` and logs what it hears. */
async function playWith(
  setup: (container: HTMLElement, ctx: GameContext, log: unknown[]) => void,
) {
  const log: unknown[] = [];
  const game = fakeGame('pad', 'Pad', {
    onMount: (container, ctx) => {
      setup(container, ctx, log);
    },
  });
  const view = renderApp([game.manifest], { path: '/games/pad/' });
  await screen.findByText('Pad is running');
  const area = screen.getByText('Pad is running');
  return { ...view, log, area };
}

function swipe(
  target: Element,
  from: [number, number],
  to: [number, number],
  pointerType = 'touch',
) {
  const at = ([clientX, clientY]: [number, number]) => ({
    pointerId: 1,
    pointerType,
    clientX,
    clientY,
    isPrimary: true,
  });
  fireEvent.pointerDown(target, at(from));
  fireEvent.pointerMove(target, at(to));
  fireEvent.pointerUp(target, at(to));
}

async function leaveGame(user: ReturnType<typeof renderApp>['user']) {
  await user.click(screen.getByRole('link', { name: 'Back to games' }));
}

describe('swipes', () => {
  it('reports the direction of each swipe, by touch or mouse drag', async () => {
    const { log, area } = await playWith((container, ctx, log) => {
      ctx.input.onSwipe(container, (direction) => log.push(direction));
    });

    swipe(area, [100, 100], [100, 40]);
    swipe(area, [100, 100], [100, 170]);
    swipe(area, [100, 100], [30, 110]);
    swipe(area, [100, 100], [180, 80], 'mouse');

    expect(log).toEqual(['up', 'down', 'left', 'right']);
  });

  it('ignores movements shorter than the minimum distance', async () => {
    const { log, area } = await playWith((container, ctx, log) => {
      ctx.input.onSwipe(container, (direction) => log.push(direction));
      ctx.input.onSwipe(
        container,
        (direction) => log.push(`far ${direction}`),
        {
          minDistance: 80,
        },
      );
    });

    swipe(area, [100, 100], [110, 95]); // a tap with a small wobble
    swipe(area, [100, 100], [160, 100]); // far enough for the default only

    expect(log).toEqual(['right']);
  });

  it('ignores a swipe the browser cancels', async () => {
    const { log, area } = await playWith((container, ctx, log) => {
      ctx.input.onSwipe(container, (direction) => log.push(direction));
    });

    fireEvent.pointerDown(area, {
      pointerId: 1,
      isPrimary: true,
      clientX: 0,
      clientY: 0,
    });
    fireEvent.pointerCancel(area, { pointerId: 1 });
    fireEvent.pointerUp(area, { pointerId: 1, clientX: 200, clientY: 0 });

    expect(log).toEqual([]);
  });
});

describe('key mapping', () => {
  const arrowsAndWasd = {
    ArrowUp: 'up',
    w: 'up',
    ArrowLeft: 'left',
    a: 'left',
    ' ': 'jump',
  } as const;

  it('turns mapped keys into game actions and ignores the rest', async () => {
    const { user, log } = await playWith((_container, ctx, log) => {
      ctx.input.onKeys(arrowsAndWasd, (action) => log.push(action));
    });

    await user.keyboard('{ArrowUp}W{ArrowLeft}a x{Enter}');

    expect(log).toEqual(['up', 'up', 'left', 'left', 'jump']);
  });

  it('stops mapped keys from scrolling the page', async () => {
    const { area } = await playWith((_container, ctx) => {
      ctx.input.onKeys(arrowsAndWasd, () => {});
    });

    expect(fireEvent.keyDown(area, { key: 'ArrowUp' })).toBe(false);
    expect(fireEvent.keyDown(area, { key: 'x' })).toBe(true);
  });

  it("leaves keys pressed on the play page's own buttons alone", async () => {
    const { user, log } = await playWith((_container, ctx, log) => {
      ctx.input.onKeys(arrowsAndWasd, (action) => log.push(action));
    });

    screen.getByRole('button', { name: 'About' }).focus();
    await user.keyboard(' ');

    expect(log).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'About Pad' })).toBeVisible();
  });
});

describe("keys on the game's own controls", () => {
  it("lets Space and Enter press the game's own buttons", async () => {
    const { user, log } = await playWith((container, ctx, log) => {
      const button = document.createElement('button');
      button.textContent = 'Easy';
      button.addEventListener('click', () => log.push('clicked'));
      container.append(button);
      ctx.input.onKeys({ ' ': 'jump', Enter: 'jump' }, (action) =>
        log.push(action),
      );
    });

    screen.getByRole('button', { name: 'Easy' }).focus();
    await user.keyboard(' {Enter}');

    expect(log).toEqual(['clicked', 'clicked']);
  });
});

describe('key release', () => {
  it('reports when a mapped key is let go', async () => {
    const { user, log } = await playWith((_container, ctx, log) => {
      ctx.input.onKeys({ x: 'cross' }, (action) => log.push(`down ${action}`), {
        release: (action) => log.push(`up ${action}`),
      });
    });

    await user.keyboard('{X>}{/X}');

    expect(log).toEqual(['down cross', 'up cross']);
  });
});

describe('key positions', () => {
  it('matches a key by its position (KeyboardEvent.code) when its character is not mapped', async () => {
    const { log, area } = await playWith((_container, ctx, log) => {
      ctx.input.onKeys({ '1': 'one', Digit2: 'two' }, (action, event) =>
        log.push(`${action}${event.shiftKey ? ' with shift' : ''}`),
      );
    });

    fireEvent.keyDown(area, { key: '1', code: 'Digit1' });
    fireEvent.keyDown(area, { key: '@', code: 'Digit2', shiftKey: true });
    fireEvent.keyDown(area, { key: '"', code: 'Digit2', shiftKey: true });

    expect(log).toEqual(['one', 'two with shift', 'two with shift']);
  });
});

describe('key mapping after using the top bar', () => {
  it('still plays by keyboard after the About panel closes', async () => {
    const { user, log } = await playWith((_container, ctx, log) => {
      ctx.input.onKeys({ ArrowUp: 'up' }, (action) => log.push(action));
    });

    await user.click(screen.getByRole('button', { name: 'About' }));
    await user.keyboard('{ArrowUp}'); // inside the panel: not for the game
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.keyboard('{ArrowUp}');

    expect(log).toEqual(['up']);
  });
});

describe('pointer', () => {
  it('reports mouse and touch presses the same way, relative to the target', async () => {
    const { log, area } = await playWith((container, ctx, log) => {
      ctx.input.onPointer(container, {
        down: (point) => log.push(['down', point]),
        up: (point) => log.push(['up', point]),
      });
    });
    const press = (pointerType: string) => {
      fireEvent.pointerDown(area, { pointerType, clientX: 30, clientY: 40 });
      fireEvent.pointerUp(area, { pointerType, clientX: 35, clientY: 45 });
    };

    press('mouse');
    press('touch');

    const strip = (entries: unknown[]) =>
      entries.map((entry) => {
        const [type, { x, y }] = entry as [string, PointerPoint];
        return [type, x, y];
      });
    expect(strip(log.slice(0, 2))).toEqual([
      ['down', 30, 40],
      ['up', 35, 45],
    ]);
    expect(strip(log.slice(2))).toEqual(strip(log.slice(0, 2)));
    expect(
      log.map((entry) => (entry as [string, PointerPoint])[1].kind),
    ).toEqual(['mouse', 'mouse', 'touch', 'touch']);
  });
});

describe('pointer buttons', () => {
  it('says which mouse button pressed, and can keep the context menu away', async () => {
    const { log, area } = await playWith((container, ctx, log) => {
      ctx.input.onPointer(
        container,
        { down: (point) => log.push(point.button) },
        { blockContextMenu: true },
      );
    });

    fireEvent.pointerDown(area, { pointerType: 'mouse', button: 0 });
    fireEvent.pointerDown(area, { pointerType: 'mouse', button: 2 });
    fireEvent.pointerDown(area, { pointerType: 'mouse', button: 1 });
    fireEvent.pointerDown(area, { pointerType: 'touch', button: 0 });
    const menuShown = fireEvent.contextMenu(area);

    expect(log).toEqual(['primary', 'secondary', 'middle', 'primary']);
    expect(menuShown).toBe(false);
  });
});

describe('context menu', () => {
  it('leaves the context menu alone unless asked', async () => {
    const { area } = await playWith((container, ctx) => {
      ctx.input.onPointer(container, { down: () => {} });
    });

    expect(fireEvent.contextMenu(area)).toBe(true);
  });
});

describe('pointer cancel', () => {
  it('reports a press the browser cancels as released', async () => {
    const { log, area } = await playWith((container, ctx, log) => {
      ctx.input.onPointer(container, {
        down: () => log.push('down'),
        up: () => log.push('up'),
      });
    });

    fireEvent.pointerDown(area, { pointerType: 'touch' });
    fireEvent.pointerCancel(area, { pointerType: 'touch' });

    expect(log).toEqual(['down', 'up']);
  });
});

describe('cleanup', () => {
  it('removes every listener when the game unmounts, even ones the game kept', async () => {
    let container: HTMLElement | undefined;
    const { user, log } = await playWith((element, ctx, log) => {
      container = element;
      ctx.input.onSwipe(element, (direction) => log.push(direction));
      ctx.input.onKeys({ ArrowUp: 'up' }, (action) => log.push(action));
      ctx.input.onPointer(element, { down: () => log.push('down') });
    });

    await leaveGame(user);
    const target = container as HTMLElement;
    document.body.append(target); // keep it in the page so events still bubble
    swipe(target, [100, 100], [100, 10]);
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    target.remove();

    expect(log).toEqual([]);
  });

  it('removes listeners early when the game asks', async () => {
    const { user, log, area } = await playWith((container, ctx, log) => {
      const stopKeys = ctx.input.onKeys({ ArrowUp: 'up' }, (action) =>
        log.push(action),
      );
      const stopSwipes = ctx.input.onSwipe(container, (direction) =>
        log.push(direction),
      );
      stopKeys();
      stopSwipes();
    });

    await user.keyboard('{ArrowUp}');
    swipe(area, [100, 100], [100, 10]);

    expect(log).toEqual([]);
  });
});
