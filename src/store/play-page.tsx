import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { GameInstance, GameManifest } from '../platform';
import {
  clearGameData,
  createGameStorage,
  createInputKit,
  type SafeStorage,
  type SoundEngine,
} from '../platform/host';
import { strings } from '../strings';
import { AboutPanel } from './about-panel';
import { AppLink } from './app-link';
import {
  AboutIcon,
  BackIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  RestartIcon,
  SoundOffIcon,
  SoundOnIcon,
} from './icons';
import { recordPlay } from './recently-played';
import { ResetDialog } from './reset-dialog';
import { RotateHint } from './rotate-hint';
import { useFullscreen } from './use-fullscreen';
import { useMediaQuery } from './use-media-query';
import { usePlayLock } from './use-play-lock';

type Status = 'loading' | 'ready' | 'failed';
type Overlay = 'none' | 'about' | 'reset';

/** The orientation that a phone held the other way would need, per game. */
const wrongWayQuery = {
  any: 'not all',
  portrait: '(pointer: coarse) and (orientation: landscape)',
  landscape: '(pointer: coarse) and (orientation: portrait)',
} as const;

function BarButton({
  label,
  icon,
  pressed,
  disabled,
  onClick,
  buttonRef,
}: {
  label: string;
  icon: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-0 text-sm font-medium text-ink disabled:cursor-default disabled:opacity-50 aria-pressed:bg-pressed sm:border sm:border-line sm:px-3 sm:aria-pressed:border-ink"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

/**
 * Mounts the game into `container` and unmounts it on leaving. Pauses it
 * while the page is hidden. `resetAndRemount` unmounts the game, runs `reset`
 * (so nothing the game saves while unmounting survives), then mounts it again.
 */
function useMountedGame(
  game: GameManifest,
  storage: SafeStorage,
  sound: SoundEngine,
  containerRef: React.RefObject<HTMLDivElement | null>,
) {
  const instanceRef = useRef<GameInstance | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [mountCount, setMountCount] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    const input = createInputKit(container);
    const channel = sound.channel();

    game
      .load()
      .then((module) => {
        if (cancelled) return;
        instanceRef.current = module.mount(container, {
          gameId: game.id,
          storage: createGameStorage(storage, game.id, module.storage),
          input: input.kit,
          sound: channel.sound,
        });
        setStatus('ready');
        recordPlay(storage, game.id);
        container.focus({ preventScroll: true });
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });

    return () => {
      cancelled = true;
      instanceRef.current?.unmount();
      instanceRef.current = null;
      input.dispose();
      channel.dispose();
      container.replaceChildren();
    };
  }, [game, storage, sound, containerRef, mountCount]);

  // Pause while the tab or app is in the background; resume only what we paused.
  useEffect(() => {
    let paused: GameInstance | null = null;
    const onVisibility = () => {
      const instance = instanceRef.current;
      if (document.visibilityState === 'hidden') {
        if (instance && paused !== instance) {
          instance.pause?.();
          paused = instance;
        }
      } else if (paused) {
        if (paused === instance) instance.resume?.();
        paused = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const resetAndRemount = (reset: () => void) => {
    instanceRef.current?.unmount();
    instanceRef.current = null;
    reset();
    setStatus('loading');
    setMountCount((n) => n + 1);
  };

  return { instanceRef, status, resetAndRemount };
}

/** Full-viewport play page: slim top bar above the game's own drawing area. */
export function PlayPage({
  game,
  storage,
  sound,
}: {
  game: GameManifest;
  storage: SafeStorage;
  sound: SoundEngine;
}) {
  const pageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const aboutRef = useRef<HTMLButtonElement>(null);
  const [overlay, setOverlay] = useState<Overlay>('none');
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [muted, setMuted] = useState(sound.muted);
  const { instanceRef, status, resetAndRemount } = useMountedGame(
    game,
    storage,
    sound,
    containerRef,
  );
  const fullscreen = useFullscreen(pageRef);
  const heldWrongWay = useMediaQuery(wrongWayQuery[game.orientation]);
  usePlayLock();

  /** Closes the panel or dialog and returns focus to the About button that opened it. */
  const closeOverlay = useCallback(() => {
    setOverlay('none');
    aboutRef.current?.focus();
  }, []);

  useEffect(() => {
    if (overlay === 'none') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeOverlay();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [overlay, closeOverlay]);

  const resetProgress = () => {
    setOverlay('none');
    resetAndRemount(() => {
      clearGameData(storage, game.id);
    });
  };

  const restart = () => {
    instanceRef.current?.restart();
    containerRef.current?.focus({ preventScroll: true });
  };

  const modal = overlay === 'reset';

  return (
    <div
      ref={pageRef}
      className="relative flex h-dvh touch-none flex-col overflow-hidden bg-bg"
    >
      <header
        inert={modal}
        className="flex h-[52px] flex-none items-center gap-2 border-b border-line bg-surface px-1 sm:h-[60px] sm:px-4"
      >
        <AppLink
          to={{ page: 'store' }}
          aria-label={strings.backToGamesLabel}
          className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-[10px] font-medium text-ink no-underline sm:px-3"
        >
          <BackIcon />
          <span className="hidden sm:inline">{strings.backToGames}</span>
        </AppLink>
        <h1 className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold sm:text-lg">
          {game.title}
        </h1>
        <BarButton
          label={strings.restart}
          icon={<RestartIcon />}
          disabled={status !== 'ready'}
          onClick={restart}
        />
        <BarButton
          label={strings.mute}
          icon={muted ? <SoundOffIcon /> : <SoundOnIcon />}
          pressed={muted}
          onClick={() => {
            sound.setMuted(!muted);
            setMuted(!muted);
          }}
        />
        <BarButton
          label={strings.about}
          icon={<AboutIcon />}
          pressed={overlay === 'about'}
          buttonRef={aboutRef}
          onClick={() => {
            setOverlay(overlay === 'about' ? 'none' : 'about');
          }}
        />
        {fullscreen.supported && (
          <BarButton
            label={strings.fullscreen}
            icon={
              fullscreen.active ? <ExitFullscreenIcon /> : <FullscreenIcon />
            }
            pressed={fullscreen.active}
            onClick={fullscreen.toggle}
          />
        )}
      </header>

      <main
        inert={modal}
        aria-label={strings.gameArea}
        className="relative flex-1 bg-stage"
      >
        <div
          ref={containerRef}
          tabIndex={-1}
          className="absolute inset-0 outline-none"
        />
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
        {game.orientation !== 'any' && heldWrongWay && !rotateDismissed && (
          <RotateHint
            title={game.title}
            orientation={game.orientation}
            onDismiss={() => {
              setRotateDismissed(true);
            }}
          />
        )}
      </main>

      {overlay === 'about' && (
        <AboutPanel
          game={game}
          onClose={closeOverlay}
          onReset={() => {
            setOverlay('reset');
          }}
        />
      )}
      {overlay === 'reset' && (
        <ResetDialog
          title={game.title}
          onCancel={closeOverlay}
          onConfirm={resetProgress}
        />
      )}
    </div>
  );
}
