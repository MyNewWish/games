import type {
  InputKit,
  PointerButton,
  PointerHandlers,
  PointerKind,
  PointerPoint,
  SwipeDirection,
} from './game-contract';

const DEFAULT_MIN_SWIPE = 30;

/** Unknown or empty pointer types (some browsers, synthetic events) count as mouse. */
const kindOf = (pointerType: string): PointerKind =>
  pointerType === 'touch' || pointerType === 'pen' ? pointerType : 'mouse';

function directionOf(dx: number, dy: number): SwipeDirection {
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** Touches and pen tips are always `primary`. */
function buttonOf(event: PointerEvent): PointerButton {
  if (kindOf(event.pointerType) !== 'mouse') return 'primary';
  if (event.button === 2) return 'secondary';
  return event.button === 1 ? 'middle' : 'primary';
}

/** Letters match in either case; other keys (`ArrowUp`, `' '`) match exactly. */
const normaliseKey = (key: string) =>
  key.length === 1 ? key.toLowerCase() : key;

/**
 * Input helpers for one mounted game. Every listener they add is tracked, so
 * `dispose` (called by the play page on unmount) removes whatever is left.
 *
 * Keys the play page's own controls need (typing, Space/Enter on a button,
 * anything inside an open panel) never reach the game; see `isForGame`.
 */
export function createInputKit(container: HTMLElement): {
  kit: InputKit;
  dispose: () => void;
} {
  const removers = new Set<() => void>();

  /** Adds listeners via `attach` (which returns their remover) and tracks them. */
  const track = (attach: () => () => void): (() => void) => {
    const detach = attach();
    const remove = () => {
      if (removers.delete(remove)) detach();
    };
    removers.add(remove);
    return remove;
  };

  const listen = <K extends keyof WindowEventMap & keyof HTMLElementEventMap>(
    target: Window | HTMLElement,
    type: K,
    listener: (event: WindowEventMap[K] & HTMLElementEventMap[K]) => void,
  ) => {
    const handler = listener as EventListener;
    target.addEventListener(type, handler);
    return () => {
      target.removeEventListener(type, handler);
    };
  };

  /**
   * Whether a key belongs to the game rather than to a page control. Keys in
   * the game itself or on the page body go to the game. Elsewhere, the game
   * gets them unless focus is in an open panel or dialog, in a text field, or
   * on a button or link (where Space and Enter press it).
   */
  const isForGame = (event: KeyboardEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return true;
    const pressesControl = event.key === ' ' || event.key === 'Enter';
    if (container.contains(target)) {
      // Space and Enter on the game's own buttons press them.
      return !(pressesControl && target.closest('button, a[href], summary'));
    }
    if (target.closest('[role="dialog"], [role="alertdialog"]')) return false;
    if (
      target.closest('input, textarea, select, [contenteditable="true"]') !==
      null
    ) {
      return false;
    }
    return !(pressesControl && target.closest('button, a[href], summary'));
  };

  /** The action for a key: by its character, else by its position on the keyboard. */
  const actionFor = <Action extends string>(
    keyMap: Readonly<Record<string, Action>>,
    event: KeyboardEvent,
  ): Action | undefined => {
    const key = normaliseKey(event.key);
    if (Object.hasOwn(keyMap, key)) return keyMap[key];
    return event.code && Object.hasOwn(keyMap, event.code)
      ? keyMap[event.code]
      : undefined;
  };

  const kit: InputKit = {
    onSwipe(target, handler, options = {}) {
      const minDistance = options.minDistance ?? DEFAULT_MIN_SWIPE;
      let start: { id: number; x: number; y: number } | undefined;
      return track(() => {
        const stopDown = listen(target, 'pointerdown', (event) => {
          if (!event.isPrimary || event.button !== 0) return;
          start = { id: event.pointerId, x: event.clientX, y: event.clientY };
        });
        const stopUp = listen(window, 'pointerup', (event) => {
          if (start?.id !== event.pointerId) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          start = undefined;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < minDistance) return;
          handler(directionOf(dx, dy));
        });
        const stopCancel = listen(window, 'pointercancel', (event) => {
          if (start?.id === event.pointerId) start = undefined;
        });
        return () => {
          stopDown();
          stopUp();
          stopCancel();
        };
      });
    },

    onKeys(keyMap, handler, options = {}) {
      return track(() => {
        const stopDown = listen(window, 'keydown', (event) => {
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          if (!isForGame(event)) return;
          const action = actionFor(keyMap, event);
          if (action === undefined) return;
          event.preventDefault();
          handler(action, event);
        });
        const { release } = options;
        if (!release) return stopDown;
        const stopUp = listen(window, 'keyup', (event) => {
          const action = actionFor(keyMap, event);
          if (action !== undefined) release(action, event);
        });
        return () => {
          stopDown();
          stopUp();
        };
      });
    },

    onPointer(target, handlers: PointerHandlers, options = {}) {
      /** The button of the press under way (moves and ups report button -1 or 0). */
      let button: PointerButton = 'primary';
      const pointAt = (event: PointerEvent): PointerPoint => {
        const box = target.getBoundingClientRect();
        return {
          x: event.clientX - box.left,
          y: event.clientY - box.top,
          kind: kindOf(event.pointerType),
          button,
        };
      };
      return track(() => {
        const stops = [
          listen(target, 'pointerdown', (event) => {
            button = buttonOf(event);
            try {
              // Keep getting move/up while a finger or the mouse button is held,
              // even outside the target.
              target.setPointerCapture(event.pointerId);
            } catch {
              // Not supported here, or the pointer is already gone.
            }
            handlers.down?.(pointAt(event));
          }),
          listen(target, 'pointermove', (event) => {
            handlers.move?.(pointAt(event));
          }),
          listen(target, 'pointerup', (event) => {
            handlers.up?.(pointAt(event));
          }),
          // A press the browser takes over (e.g. for a system gesture) ends too.
          listen(target, 'pointercancel', (event) => {
            handlers.up?.(pointAt(event));
          }),
        ];
        if (options.blockContextMenu) {
          stops.push(
            listen(target, 'contextmenu', (event) => {
              event.preventDefault();
            }),
          );
        }
        return () => {
          for (const stop of stops) stop();
        };
      });
    },
  };

  return {
    kit,
    dispose: () => {
      for (const remove of [...removers]) remove();
    },
  };
}
