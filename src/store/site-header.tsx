import type { ReactNode } from 'react';
import { strings } from '../strings';
import { AppLink } from './app-link';
import { GitHubIcon, PadIcon } from './icons';

const repoUrl = 'https://github.com/MyNewWish/games';

/** Store header with the wordmark, the search box on wider screens and a link to the source. */
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
        <AppLink
          to={{ page: 'store' }}
          className="flex items-center gap-2.5 font-display text-[17px] font-semibold text-ink no-underline"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-accent text-on-accent">
            <PadIcon />
          </span>
          {strings.brand}
        </AppLink>
        <div className="flex items-center gap-2">
          {children}
          <a
            href={repoUrl}
            aria-label={strings.sourceOnGitHub}
            title={strings.sourceOnGitHub}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:text-ink"
          >
            <GitHubIcon size={22} />
          </a>
        </div>
      </div>
    </header>
  );
}
