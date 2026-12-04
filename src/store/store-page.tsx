import { strings } from '../strings';

export function StorePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">
        {strings.storeTitle}
      </h1>
      <p className="mt-6 text-neutral-600 dark:text-neutral-400">
        {strings.storeEmpty}
      </p>
    </main>
  );
}
