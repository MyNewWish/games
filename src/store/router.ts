import { useSyncExternalStore } from 'react';

/** The site's base path, e.g. `/` or `/games/` (from Vite's `base`). */
export const basePath = import.meta.env.BASE_URL;

export type Route =
  { readonly page: 'store' } | { readonly page: 'game'; readonly id: string };

const NAVIGATE_EVENT = 'app:navigate';

/** Maps a URL path to a route: `/games/` is the store, `/games/<id>/` a game. */
export function routeFor(pathname: string): Route {
  const rest = pathname.startsWith(basePath)
    ? pathname.slice(basePath.length)
    : '';
  const id = rest.replace(/\/+$/, '');
  return id === '' ? { page: 'store' } : { page: 'game', id: decodeId(id) };
}

/** Decodes a URL path segment; a malformed one is kept as-is (matching no game). */
function decodeId(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function hrefFor(route: Route): string {
  return route.page === 'store'
    ? basePath
    : `${basePath}${encodeURIComponent(route.id)}/`;
}

/** Client-side navigation: updates the URL and re-renders without a reload. */
export function navigate(href: string): void {
  window.history.pushState(null, '', href);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(NAVIGATE_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(NAVIGATE_EVENT, onChange);
  };
}

const currentPath = () => window.location.pathname;

/** The current route; re-renders on navigation and back/forward. */
export function useRoute(): Route {
  return routeFor(useSyncExternalStore(subscribe, currentPath));
}
