import { Fragment, useId, type ReactNode } from 'react';
import type { GameManifest } from '../platform';
import { strings } from '../strings';
import { CloseIcon } from './icons';

/**
 * `https://github.com/a/b/` → `github.com/a/b`, as shown in the design, and
 * allowed to wrap only after a slash.
 */
function DisplayUrl({ url }: { url: string }) {
  const parts = url
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
    .split('/');
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          /<wbr />
        </>
      )}
      {part}
    </Fragment>
  ));
}

function Section({
  title,
  className = '',
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`flex flex-col gap-2.5 ${className}`}>
      <h3 className="text-[13px] font-semibold tracking-[0.05em] text-muted uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Details({ rows }: { rows: readonly [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-2">
      {rows.map(([term, detail]) => (
        <div key={term} className="contents">
          <dt className="font-semibold">{term}</dt>
          <dd>{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * About and credits: a side panel on desktop, a bottom sheet over a scrim on
 * phones. Shows how to play, the credit, and the way to reset progress.
 */
export function AboutPanel({
  game,
  onClose,
  onReset,
}: {
  game: GameManifest;
  onClose: () => void;
  onReset: () => void;
}) {
  const headingId = useId();
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-scrim sm:hidden"
      />
      <aside
        role="dialog"
        aria-labelledby={headingId}
        className="absolute inset-x-0 bottom-0 flex max-h-[78%] touch-pan-y flex-col gap-5 overflow-y-auto overscroll-contain rounded-t-[20px] border border-line bg-surface px-6 pt-5 pb-7 shadow-[0_12px_40px_var(--color-shadow)] sm:inset-x-auto sm:top-[76px] sm:right-4 sm:bottom-4 sm:max-h-none sm:w-[380px] sm:rounded-2xl"
      >
        <span
          aria-hidden="true"
          className="h-1 w-10 flex-none self-center rounded-sm bg-line sm:hidden"
        />
        <div className="flex items-center justify-between gap-3">
          <h2 id={headingId} className="font-display text-xl font-semibold">
            {strings.aboutTitle(game.title)}
          </h2>
          <button
            type="button"
            aria-label={strings.close}
            onClick={onClose}
            autoFocus
            className="flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-[10px] text-ink"
          >
            <CloseIcon />
          </button>
        </div>
        <p className="text-muted">{game.description}</p>
        <Section title={strings.howToPlay}>
          <Details
            rows={[
              [strings.touch, game.controls.touch],
              [strings.keyboard, game.controls.keyboard],
              [strings.mouse, game.controls.mouse],
            ]}
          />
        </Section>
        <Section title={strings.credits}>
          <Details
            rows={[
              [strings.author, game.credit.author],
              [
                strings.source,
                <a
                  href={game.credit.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent"
                >
                  <DisplayUrl url={game.credit.sourceUrl} />
                </a>,
              ],
              [strings.license, game.credit.license],
            ]}
          />
        </Section>
        <Section
          title={strings.savedProgress}
          className="border-t border-line pt-4"
        >
          <p className="text-sm text-muted">{strings.savedProgressDetail}</p>
          <button
            type="button"
            onClick={onReset}
            className="h-11 cursor-pointer self-start rounded-[10px] border border-danger px-4 font-semibold text-danger"
          >
            {strings.resetProgress}
          </button>
        </Section>
      </aside>
    </>
  );
}
