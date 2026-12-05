/**
 * Regenerates the games table in README.md from the game manifests.
 * Usage: pnpm readme
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gamesTable, withGamesTable } from '../src/tools/readme-games.ts';
import { siteOrigin } from '../src/tools/site.ts';
import { loadGames } from './load-games.ts';

const root = join(import.meta.dirname, '..');
const file = join(root, 'README.md');
const games = await loadGames(root);
const readme = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
writeFileSync(file, withGamesTable(readme, gamesTable(games, siteOrigin)));
console.log(`README.md lists ${String(games.length)} game(s).`);
