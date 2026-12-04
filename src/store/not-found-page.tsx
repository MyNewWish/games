import { strings } from '../strings';
import { AppLink } from './app-link';
import { SiteHeader } from './site-header';

export function NotFoundPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-[1280px] flex-col items-start gap-3 px-4 pt-10 pb-12 sm:px-8 lg:px-12">
        <h1 className="font-display text-[32px] leading-[1.1] font-bold tracking-[-0.02em] sm:text-[44px]">
          {strings.gameNotFound}
        </h1>
        <p className="text-muted">{strings.gameNotFoundDetail}</p>
        <AppLink
          to={{ page: 'store' }}
          className="mt-2 inline-flex h-11 items-center rounded-xl bg-accent px-5 font-semibold text-on-accent no-underline"
        >
          {strings.backToGamesLabel}
        </AppLink>
      </main>
    </>
  );
}
