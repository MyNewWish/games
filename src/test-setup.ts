import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Vitest serves from `/`; use the production base so URLs in tests match the site.
vi.stubEnv('BASE_URL', '/games/');

// jsdom doesn't implement scrolling and logs an error for every call.
window.scrollTo = () => {};

// Test globals are off, so Testing Library can't register its own cleanup.
afterEach(() => {
  cleanup();
  // Tests that render <App> without a storage backend use jsdom's localStorage.
  localStorage.clear();
});
