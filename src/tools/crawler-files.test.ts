import { describe, expect, it } from 'vitest';
import { crawlerFiles } from './crawler-files';

const origin = 'https://games.mynewwish.com';

function fileOf(name: string, games: { id: string }[], siteOrigin = origin) {
  const file = crawlerFiles(games, siteOrigin).find((f) => f.file === name);
  if (!file) throw new Error(`no file ${name}`);
  return file.content;
}

function sitemapUrls(games: { id: string }[], siteOrigin = origin) {
  const doc = new DOMParser().parseFromString(
    fileOf('sitemap.xml', games, siteOrigin),
    'application/xml',
  );
  expect(doc.querySelector('parsererror')).toBeNull();
  expect(doc.documentElement.namespaceURI).toBe(
    'http://www.sitemaps.org/schemas/sitemap/0.9',
  );
  return [...doc.getElementsByTagName('loc')].map((loc) => loc.textContent);
}

describe('crawlerFiles', () => {
  it('lists the store and every game in the sitemap as main-domain URLs', () => {
    expect(sitemapUrls([{ id: '2048' }, { id: 'sit-cat' }])).toEqual([
      'https://games.mynewwish.com/',
      'https://games.mynewwish.com/2048/',
      'https://games.mynewwish.com/sit-cat/',
    ]);
  });

  it('lists only the store when there are no games', () => {
    expect(sitemapUrls([])).toEqual(['https://games.mynewwish.com/']);
  });

  it('ignores a trailing slash on the origin', () => {
    expect(
      sitemapUrls([{ id: '2048' }], 'https://games.mynewwish.com/'),
    ).toEqual([
      'https://games.mynewwish.com/',
      'https://games.mynewwish.com/2048/',
    ]);
  });

  it('writes a robots.txt that allows everything and points at the sitemap', () => {
    const lines = fileOf('robots.txt', [{ id: '2048' }]).split('\n');
    expect(lines).toContain('User-agent: *');
    expect(lines).toContain('Allow: /');
    expect(lines).toContain('Sitemap: https://games.mynewwish.com/sitemap.xml');
    expect(lines.some((line) => line.startsWith('Disallow'))).toBe(false);
  });
});
