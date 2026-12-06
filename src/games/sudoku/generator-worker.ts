import { generate, seededRandom } from './generator.ts';
import type { PuzzleReply, PuzzleRequest } from './puzzle-source.ts';

// Runs in a Web Worker: generates one puzzle per request, off the main thread.
self.addEventListener('message', (event: MessageEvent<PuzzleRequest>) => {
  const { id, difficulty, seed } = event.data;
  const reply: PuzzleReply = {
    id,
    puzzle: generate(difficulty, seededRandom(seed)),
  };
  self.postMessage(reply);
});
