import { useSyncExternalStore, type RefObject } from 'react';

function subscribe(onChange: () => void): () => void {
  document.addEventListener('fullscreenchange', onChange);
  return () => {
    document.removeEventListener('fullscreenchange', onChange);
  };
}

const isFullscreen = () => Boolean(document.fullscreenElement);

/**
 * Fullscreen for one element. `supported` is false where the browser can't
 * do it (e.g. iPhone Safari), so the toggle can be hidden.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const active = useSyncExternalStore(subscribe, isFullscreen);
  // Older Safari has neither property, despite what the DOM types say.
  const supported =
    Boolean(document.fullscreenEnabled as boolean | undefined) &&
    typeof HTMLElement.prototype.requestFullscreen === 'function';

  const toggle = () => {
    const request = active
      ? document.exitFullscreen()
      : ref.current?.requestFullscreen();
    request?.catch(() => {
      // Refused (e.g. not triggered by a user gesture): stay as we are.
    });
  };

  return { supported, active, toggle };
}
