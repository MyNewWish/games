import { useEffect, useRef, useState } from 'react';
import type { GameInstance, GameManifest } from '../platform';
import { strings } from '../strings';
import { AppLink } from './app-link';

type Status = 'loading' | 'ready' | 'failed';

const barButton =
  'flex h-11 min-w-11 items-center justify-center gap-2 rounded-[10px] px-0 text-sm font-medium text-ink sm:border sm:border-line sm:px-3';

/** Full-viewport play page: slim top bar above the game's own drawing area. */
export function PlayPage({ game }: { game: GameManifest }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<GameInstance | null>(null);
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;

    game
      .load()
      .then((module) => {
        if (cancelled) return;
        instanceRef.current = module.mount(container, { gameId: game.id });
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });

    return () => {
      cancelled = true;
      instanceRef.current?.unmount();
      instanceRef.current = null;
      container.replaceChildren();
    };
  }, [game]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex h-[52px] flex-none items-center gap-2 border-b border-line bg-surface px-1 sm:h-[60px] sm:px-4">
        <AppLink
          to={{ page: 'store' }}
          aria-label={strings.backToGamesLabel}
          className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-[10px] font-medium text-ink no-underline sm:px-3"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span className="hidden sm:inline">{strings.backToGames}</span>
        </AppLink>
        <h1 className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold sm:text-lg">
          {game.title}
        </h1>
        <button
          type="button"
          aria-label={strings.restart}
          disabled={status !== 'ready'}
          onClick={() => instanceRef.current?.restart()}
          className={`${barButton} cursor-pointer disabled:cursor-default disabled:opacity-50`}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
          <span className="hidden sm:inline">{strings.restart}</span>
        </button>
      </header>

      <main aria-label={strings.gameArea} className="relative flex-1 bg-stage">
        <div ref={containerRef} className="absolute inset-0" />
        {status !== 'ready' && (
          <p
            role="status"
            className="absolute inset-0 flex items-center justify-center p-6 text-center text-muted"
          >
            {status === 'loading'
              ? strings.loadingGame
              : strings.gameLoadFailed}
          </p>
        )}
      </main>
    </div>
  );
}
