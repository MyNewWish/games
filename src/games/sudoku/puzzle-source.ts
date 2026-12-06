import type { Tier } from './grader.ts';
import { generate, seededRandom, type Puzzle } from './generator.ts';

/** A message to the generator worker. */
export interface PuzzleRequest {
  readonly id: number;
  readonly difficulty: Tier;
  readonly seed: number;
}

/** The generator worker's answer to a request. */
export interface PuzzleReply {
  readonly id: number;
  readonly puzzle: Puzzle;
}

/** Hands out freshly generated puzzles without freezing the page. */
export interface PuzzleSource {
  /**
   * Generates a puzzle and calls `done` with it, unless another request or
   * `dispose` comes first: only the latest request is answered.
   */
  request(difficulty: Tier, done: (puzzle: Puzzle) => void): void;
  /** Drops the request in progress, if any; its puzzle is never delivered. */
  cancel(): void;
  dispose(): void;
}

interface Pending extends PuzzleRequest {
  readonly done: (puzzle: Puzzle) => void;
}

/**
 * Generates in a Web Worker where there is one, else on the main thread
 * after a tick (so a "Generating…" state can paint first). Seeds are drawn
 * from `Math.random` on the main thread, so seeding it repeats the puzzles.
 */
export function createPuzzleSource(): PuzzleSource {
  let latest = 0;
  let pending: Pending | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const onReply = (event: MessageEvent<PuzzleReply>) => {
    if (pending?.id === event.data.id) finish(pending, event.data.puzzle);
  };

  /** The worker failed to load or crashed: carry on without it. */
  const onError = (event: Event) => {
    event.preventDefault();
    stopWorker();
    if (pending) generateHere(pending);
  };

  let worker = startWorker(onReply, onError);

  function stopWorker() {
    worker?.removeEventListener('message', onReply);
    worker?.removeEventListener('error', onError);
    worker?.terminate();
    worker = undefined;
  }

  function finish(request: Pending, puzzle: Puzzle) {
    pending = undefined;
    request.done(puzzle);
  }

  function generateHere(request: Pending) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (pending !== request) return;
      finish(request, generate(request.difficulty, seededRandom(request.seed)));
    }, 0);
  }

  return {
    request(difficulty, done) {
      latest += 1;
      const seed = Math.floor(Math.random() * 2 ** 32);
      pending = { id: latest, difficulty, seed, done };
      if (worker) {
        const message: PuzzleRequest = { id: latest, difficulty, seed };
        worker.postMessage(message);
      } else {
        generateHere(pending);
      }
    },
    cancel() {
      pending = undefined;
      clearTimeout(timer);
    },
    dispose() {
      pending = undefined;
      clearTimeout(timer);
      stopWorker();
    },
  };
}

function startWorker(
  onReply: (event: MessageEvent<PuzzleReply>) => void,
  onError: (event: Event) => void,
): Worker | undefined {
  // jsdom (tests) has no Worker.
  if (typeof Worker === 'undefined') return undefined;
  try {
    const worker = new Worker(
      new URL('./generator-worker.ts', import.meta.url),
      { type: 'module' },
    );
    worker.addEventListener('message', onReply);
    worker.addEventListener('error', onError);
    return worker;
  } catch {
    return undefined;
  }
}
