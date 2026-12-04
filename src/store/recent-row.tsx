import { useId } from 'react';
import type { GameManifest } from '../platform';
import { strings } from '../strings';
import { AppLink } from './app-link';
import { daysAgo } from './recently-played';

/** "Recently played": small cards in a row that scrolls sideways. */
export function RecentRow({
  plays,
}: {
  plays: readonly { game: GameManifest; playedAt: number }[];
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="font-display text-lg font-semibold">
        {strings.recentlyPlayed}
      </h2>
      <div className="-mx-4 flex [scrollbar-width:none] gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {plays.map(({ game, playedAt }) => (
          <AppLink
            key={game.id}
            to={{ page: 'game', id: game.id }}
            className="flex min-w-[220px] flex-none items-center gap-3 rounded-[14px] border border-line bg-surface py-2.5 pr-4 pl-2.5 text-ink no-underline"
          >
            <img
              src={game.preview.poster}
              alt=""
              loading="lazy"
              className="h-12 w-12 flex-none rounded-[10px] bg-pressed object-cover"
            />
            <span className="flex flex-col">
              <span className="font-semibold">{game.title}</span>
              <span className="text-[13px] text-muted">
                {strings.playedDaysAgo(daysAgo(playedAt))}
              </span>
            </span>
          </AppLink>
        ))}
      </div>
    </section>
  );
}
