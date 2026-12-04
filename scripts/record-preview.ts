/**
 * Records a game's store preview from the game itself:
 *
 *   pnpm record-preview <id>
 *
 * Serves the repo with Vite, opens `scripts/preview-harness.html` (just the
 * game, full window, fresh storage, seeded `Math.random`) in headless Chromium
 * at 640×480, runs the game's `src/games/<id>/preview-script.ts`, and films it
 * with Chrome's screencast. ffmpeg then writes
 * `src/games/<id>/preview/`:
 *
 * - `clip.webm` (VP9) and `clip.mp4` (H.264): silent, 480×360, the length of the script
 * - `poster.webp`: 480×360, the frame where the script called `driver.poster()`
 *
 * Needs ffmpeg on PATH (with libvpx-vp9, libx264, libwebp) and Playwright's
 * Chromium (`pnpm exec playwright install chromium`).
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from 'playwright';
import { createServer } from 'vite';
import type {
  PreviewDriver,
  PreviewScript,
} from '../src/platform/preview-contract.ts';

const RECORD = { width: 640, height: 480 };
const OUTPUT = { width: 480, height: 360 };
const SCALE = `scale=${String(OUTPUT.width)}:${String(OUTPUT.height)}:flags=lanczos`;
const MAX_CLIP_BYTES = 300 * 1024;
/** Time for the page to settle before filming starts. */
const SETTLE_MS = 600;

const root = join(import.meta.dirname, '..');

function fail(message: string): never {
  console.error(`record-preview: ${message}`);
  process.exit(1);
}

function ffmpeg(args: string[]) {
  execFileSync(
    'ffmpeg',
    ['-hide_banner', '-loglevel', 'error', '-y', ...args],
    {
      stdio: 'inherit',
    },
  );
}

async function loadScript(gameDir: string): Promise<PreviewScript> {
  const file = join(gameDir, 'preview-script.ts');
  if (!existsSync(file)) fail(`missing ${file} (export previewScript)`);
  const module = (await import(pathToFileURL(file).href)) as {
    previewScript?: unknown;
  };
  if (typeof module.previewScript !== 'function') {
    fail(`${file} must export a function named previewScript`);
  }
  return module.previewScript as PreviewScript;
}

function driverFor(page: Page, posterPath: string) {
  let posterTaken = false;
  const at = (x: number, y: number) =>
    [x * RECORD.width, y * RECORD.height] as const;
  const driver: PreviewDriver = {
    press: (key) => page.keyboard.press(key === ' ' ? 'Space' : key),
    tap: (x, y) => page.mouse.click(...at(x, y)),
    async drag(from, to) {
      await page.mouse.move(...at(...from));
      await page.mouse.down();
      await page.mouse.move(...at(...to), { steps: 8 });
      await page.mouse.up();
    },
    wait: (ms) => page.waitForTimeout(ms),
    async poster() {
      await page.screenshot({ path: posterPath });
      posterTaken = true;
    },
  };
  return { driver, posterTaken: () => posterTaken };
}

/** Playwright's own Chromium, or else an installed Chrome or Edge. */
async function launchBrowser() {
  for (const channel of [undefined, 'chrome', 'msedge']) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // Try the next browser.
    }
  }
  return fail('no Chromium found; run `pnpm exec playwright install chromium`');
}

/**
 * Writes an ffconcat list that shows each frame until the next one arrives,
 * so the clip keeps real time from `start` to `end` (seconds).
 */
function writeFrameList(
  dir: string,
  frames: readonly { file: string; time: number }[],
  start: number,
  end: number,
): string {
  const quote = (file: string) => `'${file.replaceAll('\\', '/')}'`;
  const lines = ['ffconcat version 1.0'];
  frames.forEach((frame, index) => {
    const next = frames[index + 1]?.time ?? end;
    const duration = Math.max(next - Math.max(frame.time, start), 0.001);
    lines.push(`file ${quote(frame.file)}`, `duration ${duration.toFixed(4)}`);
  });
  // The concat demuxer ignores the last duration unless the file repeats.
  const last = frames.at(-1);
  if (last) lines.push(`file ${quote(last.file)}`);
  const list = join(dir, 'frames.ffconcat');
  writeFileSync(list, lines.join('\n'));
  return list;
}

async function record(id: string) {
  const gameDir = join(root, 'src', 'games', id);
  if (!existsSync(join(gameDir, 'game.ts'))) fail(`no src/games/${id}/game.ts`);
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  } catch {
    fail('ffmpeg not found on PATH');
  }
  const script = await loadScript(gameDir);
  const work = mkdtempSync(join(tmpdir(), `preview-${id}-`));
  const posterPng = join(work, 'poster.png');

  const server = await createServer({ root, logLevel: 'error' });
  await server.listen();
  const base = server.resolvedUrls?.local[0];
  if (!base) fail('Vite did not report a local URL');

  const browser = await launchBrowser();
  let clipLength: number;
  let frameList: string;
  try {
    const page = await browser.newPage({
      viewport: RECORD,
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
    });
    await page.goto(`${base}scripts/preview-harness.html?game=${id}`);
    await page.waitForFunction('window.previewHarness !== undefined');
    const status = await page.evaluate<{ error?: string }>(
      'window.previewHarness',
    );
    if (status.error) fail(`harness: ${status.error}`);
    await page.waitForTimeout(SETTLE_MS);

    // Chrome's screencast sends a timestamped frame whenever the page repaints.
    const frames: { file: string; time: number }[] = [];
    const cdp = await page.context().newCDPSession(page);
    cdp.on('Page.screencastFrame', (frame) => {
      const file = join(
        work,
        `frame-${String(frames.length).padStart(5, '0')}.jpg`,
      );
      writeFileSync(file, Buffer.from(frame.data, 'base64'));
      frames.push({
        file,
        time: frame.metadata.timestamp ?? Date.now() / 1000,
      });
      cdp
        .send('Page.screencastFrameAck', { sessionId: frame.sessionId })
        .catch(() => {
          // The page closed while this frame was in flight.
        });
    });

    const { driver, posterTaken } = driverFor(page, posterPng);
    const startedAt = Date.now() / 1000;
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 92,
      maxWidth: RECORD.width,
      maxHeight: RECORD.height,
    });
    await script(driver);
    const endedAt = Date.now() / 1000;
    await cdp.send('Page.stopScreencast');
    clipLength = (endedAt - startedAt) * 1000;
    if (!posterTaken()) await driver.poster();
    if (frames.length === 0) fail('the screencast sent no frames');
    frameList = writeFrameList(work, frames, startedAt, endedAt);
  } finally {
    await browser.close();
    await server.close();
  }

  const outDir = join(gameDir, 'preview');
  mkdirSync(outDir, { recursive: true });
  const trim = [
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    frameList,
    '-t',
    (clipLength / 1000).toFixed(3),
    '-an',
    '-vf',
    `fps=30,${SCALE}`,
  ];
  const webm = join(outDir, 'clip.webm');
  const mp4 = join(outDir, 'clip.mp4');
  const poster = join(outDir, 'poster.webp');
  ffmpeg([
    ...trim,
    '-c:v',
    'libvpx-vp9',
    '-b:v',
    '0',
    '-crf',
    '40',
    '-row-mt',
    '1',
    webm,
  ]);
  ffmpeg([
    ...trim,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '30',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    mp4,
  ]);
  ffmpeg([
    '-i',
    posterPng,
    '-vf',
    SCALE,
    '-c:v',
    'libwebp',
    '-quality',
    '82',
    poster,
  ]);
  rmSync(work, { recursive: true, force: true });

  const kb = (file: string) => Math.round(statSync(file).size / 1024);
  const seconds = clipLength / 1000;
  console.log(`Wrote src/games/${id}/preview/`);
  console.log(`  clip.webm   ${String(kb(webm))} KB, ${seconds.toFixed(1)} s`);
  console.log(`  clip.mp4    ${String(kb(mp4))} KB`);
  console.log(`  poster.webp ${String(kb(poster))} KB`);
  if (seconds < 3 || seconds > 6) {
    console.warn('Warning: clips should be 3–6 s; adjust the preview script.');
  }
  if (statSync(webm).size > MAX_CLIP_BYTES) {
    console.warn('Warning: clip.webm is over ~300 KB; shorten the script.');
  }
}

const id = process.argv[2];
if (!id) fail('usage: pnpm record-preview <game-id>');
await record(id);
