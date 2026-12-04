import { useEffect } from 'react';

const preventDefault = (event: Event) => {
  event.preventDefault();
};

/**
 * While playing: no page scroll, no overscroll / pull-to-refresh, and no
 * Safari pinch-zoom gestures. Everything is restored when the page closes.
 * (Touch panning and zoom on the bar and game area are also turned off with
 * `touch-action: none` on those elements.)
 */
export function usePlayLock(): void {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-lock');
    document.addEventListener('gesturestart', preventDefault);
    return () => {
      root.classList.remove('play-lock');
      document.removeEventListener('gesturestart', preventDefault);
    };
  }, []);
}
