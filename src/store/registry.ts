import { gameOrientations, type GameManifest } from '../platform';

/** Modules found by the manifest glob, keyed by their file path. */
export type ManifestModules = Record<string, { manifest?: unknown }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/** Returns a list of problems with one manifest; empty means valid. */
function problemsIn(manifest: unknown, folder: string): string[] {
  if (!isRecord(manifest)) return ['must export `manifest` (an object)'];

  const problems: string[] = [];
  const need = (ok: boolean, field: string, rule: string) => {
    if (!ok) problems.push(`${field} ${rule}`);
  };

  need(manifest.id === folder, 'id', `must equal the folder name '${folder}'`);
  need(isText(manifest.title), 'title', 'must be non-empty text');
  need(isText(manifest.description), 'description', 'must be non-empty text');
  need(
    Array.isArray(manifest.tags) && manifest.tags.every(isText),
    'tags',
    'must be a list of non-empty text',
  );

  const preview = isRecord(manifest.preview) ? manifest.preview : {};
  need(isText(preview.poster), 'preview.poster', 'must be an image URL');
  if (preview.video !== undefined) {
    const video = isRecord(preview.video) ? preview.video : {};
    need(isText(video.webm), 'preview.video.webm', 'must be a video URL');
    need(
      video.mp4 === undefined || isText(video.mp4),
      'preview.video.mp4',
      'must be a video URL',
    );
  }

  const credit = isRecord(manifest.credit) ? manifest.credit : {};
  for (const key of ['author', 'sourceUrl', 'license']) {
    need(isText(credit[key]), `credit.${key}`, 'must be non-empty text');
  }

  const controls = isRecord(manifest.controls) ? manifest.controls : {};
  for (const key of ['touch', 'keyboard', 'mouse']) {
    need(isText(controls[key]), `controls.${key}`, 'must be non-empty text');
  }

  need(
    gameOrientations.includes(manifest.orientation as never),
    'orientation',
    `must be one of ${gameOrientations.join(', ')}`,
  );
  need(typeof manifest.load === 'function', 'load', 'must be a function');
  return problems;
}

/**
 * Validates every manifest and returns them sorted by title. Throws one error
 * listing every problem, so a bad manifest fails the test run (and CI) early.
 */
export function createRegistry(
  modules: ManifestModules,
): readonly GameManifest[] {
  const errors: string[] = [];
  const manifests: GameManifest[] = [];

  for (const [path, module] of Object.entries(modules)) {
    const folder = /games\/([^/]+)\/manifest\.ts$/.exec(path)?.[1] ?? '';
    const problems = problemsIn(module.manifest, folder);
    if (problems.length > 0) {
      errors.push(`${path}: ${problems.join('; ')}`);
    } else {
      manifests.push(module.manifest as GameManifest);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid game manifest(s):\n${errors.join('\n')}`);
  }
  return manifests.sort((a, b) => a.title.localeCompare(b.title));
}

/** Every game in the repo, wired at build time from `src/games/<id>/manifest.ts`. */
export const games = createRegistry(
  import.meta.glob<{ manifest?: unknown }>('../games/*/manifest.ts', {
    eager: true,
  }),
);
