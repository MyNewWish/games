import type { GameManifest } from '../platform';
import { strings } from '../strings';
import { AppLink } from './app-link';
import { GamePreview } from './game-preview';
import { SiteHeader } from './site-header';

export function StorePage({ games }: { games: readonly GameManifest[] }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 pt-5 pb-12 sm:gap-7 sm:px-8 sm:pt-10 lg:px-12">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-[32px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[44px]">
            {strings.storeTitle}
          </h1>
          <p className="text-muted">{strings.storeTagline}</p>
        </div>

        {games.length > 0 ? (
          <section
            aria-label={strings.allGamesLabel}
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5"
          >
            {games.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </section>
        ) : (
          <EmptyStore />
        )}
      </main>
    </>
  );
}

function GameCard({ game }: { game: GameManifest }) {
  return (
    <AppLink
      to={{ page: 'game', id: game.id }}
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink no-underline"
    >
      <span className="block aspect-[4/3] overflow-hidden bg-pressed">
        <GamePreview title={game.title} preview={game.preview} />
      </span>
      <span className="flex flex-col gap-1 p-3 sm:p-4">
        <span className="font-display text-[17px] font-semibold">
          {game.title}
        </span>
        <span className="line-clamp-2 text-sm text-muted">
          {game.description}
        </span>
        <span className="mt-1 text-xs font-medium tracking-[0.04em] text-muted uppercase">
          {game.tags.join(strings.tagSeparator)}
        </span>
      </span>
    </AppLink>
  );
}

function EmptyStore() {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-16 text-center"
    >
      <svg
        width="44"
        height="44"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-muted"
        aria-hidden="true"
      >
        <rect x="3" y="7" width="18" height="11" rx="4" />
        <path d="M8 11v3M6.5 12.5h3" />
      </svg>
      <p className="font-display text-xl font-semibold">{strings.storeEmpty}</p>
      <p className="text-muted">{strings.storeEmptyDetail}</p>
    </div>
  );
}
