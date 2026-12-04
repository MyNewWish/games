import { strings } from '../strings';
import { AppLink } from './app-link';

/** Store header with the wordmark. Search joins it in a later ticket. */
export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
        <AppLink
          to={{ page: 'store' }}
          className="flex items-center gap-2.5 font-display text-[17px] font-semibold text-ink no-underline"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-accent text-on-accent">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="7" width="18" height="11" rx="4" />
              <path d="M8 11v3M6.5 12.5h3" />
            </svg>
          </span>
          {strings.brand}
        </AppLink>
      </div>
    </header>
  );
}
