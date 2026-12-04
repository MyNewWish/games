import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GamePreview as Preview } from '../platform';
import { strings } from '../strings';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function reducedMotionQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia(REDUCED_MOTION)
    : undefined;
}

function subscribeMotion(onChange: () => void): () => void {
  const query = reducedMotionQuery();
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/** False when the player prefers reduced motion or has data saving turned on. */
function motionAllowed(): boolean {
  const saveData =
    (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData === true;
  return reducedMotionQuery()?.matches !== true && !saveData;
}

const coverBox = 'block h-full w-full object-cover';

/**
 * A game's store preview: a silent looping clip that plays only while on
 * screen, or the still poster when there is no clip or motion is unwanted.
 */
export function GamePreview({
  title,
  preview,
}: {
  title: string;
  preview: Preview;
}) {
  const label = strings.previewLabel(title);
  const allowMotion = useSyncExternalStore(subscribeMotion, motionAllowed);

  if (!preview.video || !allowMotion) {
    return (
      <img
        src={preview.poster}
        alt={label}
        loading="lazy"
        className={coverBox}
      />
    );
  }
  return (
    <PreviewClip label={label} poster={preview.poster} video={preview.video} />
  );
}

function PreviewClip({
  label,
  poster,
  video,
}: {
  label: string;
  poster: string;
  video: NonNullable<Preview['video']>;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [loopProgress, setLoopProgress] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          element.play().catch(() => {
            // Autoplay can be refused (e.g. low-power mode); the poster stays visible.
          });
        } else {
          element.pause();
        }
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div className="relative h-full w-full">
      <video
        ref={ref}
        aria-label={label}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        className={coverBox}
        onTimeUpdate={(event) => {
          const { currentTime, duration } = event.currentTarget;
          setLoopProgress(duration > 0 ? currentTime / duration : 0);
        }}
      >
        <source src={video.webm} type="video/webm" />
        {video.mp4 && <source src={video.mp4} type="video/mp4" />}
      </video>
      {/* Thin bar along the bottom showing how far through the loop the clip is. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[3px] bg-track"
      >
        <div
          className="h-full bg-accent"
          style={{ width: `${String(loopProgress * 100)}%` }}
        />
      </div>
    </div>
  );
}
