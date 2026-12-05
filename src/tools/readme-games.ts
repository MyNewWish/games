import { gameUrl, type GameListing } from './site.ts';

const START = '<!-- games:start -->';
const END = '<!-- games:end -->';

/** Escapes text for a Markdown table cell (a pipe would end the cell). */
const cell = (text: string) =>
  text.replaceAll('|', '\\|').replaceAll('\n', ' ');

/** A Markdown table of every game, each linked to where it is played. */
export function gamesTable(
  games: readonly Pick<
    GameListing,
    'id' | 'title' | 'description' | 'tags' | 'credit'
  >[],
  siteOrigin: string,
): string {
  const rows = games.map((game) =>
    [
      `[${cell(game.title)}](${gameUrl(siteOrigin, game.id)})`,
      cell(game.description),
      cell(game.tags.join(', ')),
      `[${cell(game.credit.author)}](${game.credit.sourceUrl})`,
      cell(game.credit.license),
    ].join(' | '),
  );
  return [
    '| Game | Description | Tags | Original author | License |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row} |`),
  ].join('\n');
}

/** Puts `table` between the README's games markers, leaving the rest as-is. */
export function withGamesTable(readme: string, table: string): string {
  const start = readme.indexOf(START);
  const end = readme.indexOf(END);
  if (start === -1 || end < start) {
    throw new Error(`README needs ${START} and ${END} markers, in that order`);
  }
  return `${readme.slice(0, start + START.length)}\n${table}\n${readme.slice(end)}`;
}
