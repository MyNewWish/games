import type { GameManifest } from '../platform';

const normalise = (text: string) =>
  text.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Games matching both the search (over title, description and tags; case and
 * extra spaces ignored) and the tag (`undefined` means any tag).
 */
export function filterGames(
  games: readonly GameManifest[],
  query: string,
  tag: string | undefined,
): readonly GameManifest[] {
  const needle = normalise(query);
  return games.filter(
    (game) =>
      (tag === undefined || game.tags.includes(tag)) &&
      [game.title, game.description, ...game.tags].some((field) =>
        normalise(field).includes(needle),
      ),
  );
}

/** Every tag in the catalogue, most used first, then A–Z. */
export function tagsByUse(games: readonly GameManifest[]): string[] {
  const counts = new Map<string, number>();
  for (const tag of games.flatMap((game) => game.tags)) {
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([tag]) => tag);
}
