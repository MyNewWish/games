const orientationNames = { portrait: 'portrait', landscape: 'landscape' };

/** All user-facing store text lives here so it can be translated later. */
export const strings = {
  brand: 'mynewwish games',
  siteDescription:
    'Free, ad-free single-player games that run in your browser.',
  sourceOnGitHub: 'Source on GitHub',
  documentTitle: (page: string) => `${page} · mynewwish games`,
  tagSeparator: ' · ',
  storeTitle: 'Games',
  storeTagline:
    'Free single-player games. No ads, no sign-up — your progress stays on this device.',
  storeEmpty: 'No games yet. Check back soon!',
  storeEmptyDetail: 'New games are added here as they are ready.',
  allGamesLabel: 'All games',
  previewLabel: (title: string) => `${title} gameplay preview`,
  backToGames: 'Games',
  backToGamesLabel: 'Back to games',
  restart: 'Restart',
  loadingGame: 'Loading game…',
  gameLoadFailed: 'This game failed to load. Try again later.',
  gameNotFound: 'Game not found',
  gameNotFoundDetail:
    "We couldn't find that game. It may have moved or been removed.",
  gameArea: 'Game',

  // Store: search, tags, recently played
  searchGames: 'Search games',
  filterByTag: 'Filter by tag',
  allTags: 'All',
  noResults: 'No games found',
  noResultsDetail: 'Try another word or tag.',
  clearFilters: 'Clear filters',
  recentlyPlayed: 'Recently played',
  playedDaysAgo: (days: number) =>
    days <= 0
      ? 'Played today'
      : days === 1
        ? 'Played yesterday'
        : `Played ${String(days)} days ago`,

  // Play page: top bar
  mute: 'Mute',
  about: 'About',
  fullscreen: 'Fullscreen',

  // Play page: about and credits
  aboutTitle: (title: string) => `About ${title}`,
  close: 'Close',
  howToPlay: 'How to play',
  touch: 'Touch',
  keyboard: 'Keyboard',
  mouse: 'Mouse',
  credits: 'Credits',
  author: 'Author',
  source: 'Source',
  license: 'License',
  savedProgress: 'Saved progress',
  savedProgressDetail: 'Saved in this browser on this device only.',
  resetProgress: 'Reset progress',

  // Play page: reset confirmation
  resetTitle: (title: string) => `Reset ${title} progress?`,
  resetDetail: (title: string) =>
    `This clears your saved progress for ${title} on this device. It can't be undone.`,
  cancel: 'Cancel',

  // Play page: rotate hint
  rotateTitle: 'Rotate your phone',
  rotateDetail: (title: string, orientation: 'portrait' | 'landscape') =>
    `${title} plays best in ${orientationNames[orientation]}.`,
  playAnyway: 'Play anyway',
} as const;
