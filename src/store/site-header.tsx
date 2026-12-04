import type { ReactNode } from 'react';
import { strings } from '../strings';
import { AppLink } from './app-link';
import { PadIcon } from './icons';

/** Store header with the wordmark, and the search box on wider screens. */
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
        {children}
      </div>
    </header>
  );
}
