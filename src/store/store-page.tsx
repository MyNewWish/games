import { useRef, useState } from 'react';
import type { GameManifest } from '../platform';
import type { SafeStorage } from '../platform/host';
import { strings } from '../strings';
import { AppLink } from './app-link';
import { useFillerCardCount, wantsFiller } from './filler-inventory';
import { filterGames, tagsByUse } from './game-filter';
import { GamePreview } from './game-preview';
import { PadIcon } from './icons';
import { RecentRow } from './recent-row';
import { recentlyPlayed } from './recently-played';
import { SiteHeader } from './site-header';
import { NoResults, SearchBox, TagChips } from './store-filters';
import { useMediaQuery } from './use-media-query';

export function StorePage({
  games,
  storage,
}: {
  games: readonly GameManifest[];
  storage: SafeStorage;
}) {
  const [recent] = useState(() => recentlyPlayed(storage, games));
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | undefined>(undefined);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchInHeader = useMediaQuery('(min-width: 640px)');
  const shown = filterGames(games, query, tag);
  const fillerCount = useFillerCardCount();
  const unfiltered = query.trim() === '' && tag === undefined;
  const cards =
    unfiltered && wantsFiller(games)
      ? Array.from({ length: fillerCount }, () => shown).flat()
      : shown;

  const clearFilters = () => {
    setQuery('');
    setTag(undefined);
    searchRef.current?.focus();
  };

  const search = (
    <SearchBox
      value={query}
      onChange={setQuery}
      inHeader={searchInHeader}
      inputRef={searchRef}
    />
  );

  return (
    <>
      <SiteHeader>{searchInHeader && search}</SiteHeader>
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 pt-5 pb-12 sm:gap-7 sm:px-8 sm:pt-10 lg:px-12">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-[32px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[44px]">
            {strings.storeTitle}
          </h1>
          <p className="text-muted">{strings.storeTagline}</p>
        </div>

        {!searchInHeader && search}

        {games.length === 0 ? (
          <EmptyStore />
        ) : (
          <>
            {recent.length > 0 && <RecentRow plays={recent} />}
            <TagChips
              tags={tagsByUse(games)}
              selected={tag}
              onSelect={setTag}
            />
            {shown.length > 0 ? (
              <section
                aria-label={strings.allGamesLabel}
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5"
              >
                {cards.map((game, index) => (
                  <GameCard key={`${game.id}-${String(index)}`} game={game} />
                ))}
              </section>
            ) : (
              <NoResults onClear={clearFilters} />
            )}
          </>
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
      <PadIcon size={44} strokeWidth={1.8} className="text-muted" />
      <p className="font-display text-xl font-semibold">{strings.storeEmpty}</p>
      <p className="text-muted">{strings.storeEmptyDetail}</p>
    </div>
  );
}
