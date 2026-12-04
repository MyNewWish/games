import { describe, expect, it } from 'vitest';
import { createRegistry } from './registry';

const validManifest = (id: string, title: string) => ({
  id,
  title,
  description: 'A test game.',
  tags: ['Puzzle'],
  preview: { poster: '/poster.png', video: { webm: '/clip.webm' } },
  credit: {
    author: 'Someone',
    sourceUrl: 'https://example.com',
    license: 'MIT',
  },
  controls: { touch: 'Tap.', keyboard: 'Arrows.', mouse: 'Click.' },
  orientation: 'any',
  load: () =>
    Promise.resolve({ mount: () => ({ unmount() {}, restart() {} }) }),
});

const manifestPath = (id: string) => `../games/${id}/manifest.ts`;

describe('game registry', () => {
  it('accepts valid manifests and lists them by title', () => {
    const registry = createRegistry({
      [manifestPath('zebra')]: {
        manifest: validManifest('zebra', 'Zebra Run'),
      },
      [manifestPath('apple')]: {
        manifest: validManifest('apple', 'Apple Drop'),
      },
    });

    expect(registry.map((g) => g.id)).toEqual(['apple', 'zebra']);
  });

  it('accepts a manifest whose preview has only a poster', () => {
    const manifest = {
      ...validManifest('still', 'Still'),
      preview: { poster: '/p.png' },
    };

    expect(
      createRegistry({ [manifestPath('still')]: { manifest } }),
    ).toHaveLength(1);
  });

  it.each([
    ['title', { title: '' }],
    ['description', { description: undefined }],
    ['tags', { tags: 'Puzzle' }],
    ['preview.poster', { preview: { video: { webm: '/clip.webm' } } }],
    ['preview.video.webm', { preview: { poster: '/p.png', video: {} } }],
    ['credit.license', { credit: { author: 'A', sourceUrl: 'https://x.dev' } }],
    ['controls.mouse', { controls: { touch: 'Tap.', keyboard: 'Keys.' } }],
    ['orientation', { orientation: 'sideways' }],
    ['load', { load: 'not a function' }],
  ])('rejects a manifest with an invalid %s', (field, override) => {
    const manifest = { ...validManifest('broken', 'Broken'), ...override };

    expect(() =>
      createRegistry({ [manifestPath('broken')]: { manifest } }),
    ).toThrow(
      new RegExp(
        `games/broken/manifest\\.ts: .*${field.replaceAll('.', '\\.')}`,
      ),
    );
  });

  it('rejects a manifest whose id does not match its folder', () => {
    expect(() =>
      createRegistry({
        [manifestPath('folder-name')]: {
          manifest: validManifest('other-id', 'X'),
        },
      }),
    ).toThrow(/games\/folder-name\/manifest\.ts: .*id/);
  });

  it('rejects a manifest file that does not export `manifest`', () => {
    expect(() => createRegistry({ [manifestPath('empty')]: {} })).toThrow(
      /games\/empty\/manifest\.ts: .*export/,
    );
  });

  it('reports every problem at once', () => {
    const manifest = {
      ...validManifest('many', 'Many'),
      title: '',
      orientation: 'up',
    };

    expect(() =>
      createRegistry({ [manifestPath('many')]: { manifest } }),
    ).toThrow(/title[\s\S]*orientation/);
  });

  it('loads every real game manifest in the repo without errors', async () => {
    await expect(import('./registry')).resolves.toHaveProperty('games');
  });
});
