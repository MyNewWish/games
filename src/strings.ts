/** All user-facing store text lives here so it can be translated later. */
export const strings = {
  brand: 'mynewwish games',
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
} as const;
