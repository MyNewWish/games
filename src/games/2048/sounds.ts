import type { SoundEffect, SoundNote } from '../../platform';
import type { GameState } from './rules';

/** A soft swoosh as the tiles slide. */
const slide: SoundNote = {
  wave: 'noise',
  lowpass: 900,
  duration: 0.07,
  volume: 0.25,
};

/** Middle C: the pitch of the smallest merge (two 2s make a 4). */
const BASE_PITCH = 261.63;

/**
 * The pitch for a merge that makes `value`: two semitones higher for every
 * doubling, so 4 → C4, 8 → D4, … 2048 → F♯5.
 */
export function mergePitch(value: number): number {
  const doublings = Math.max(Math.log2(value) - 2, 0);
  return BASE_PITCH * 2 ** ((doublings * 2) / 12);
}

const pop = (pitch: number): SoundNote => ({
  wave: 'triangle',
  frequency: pitch,
  endFrequency: pitch * 1.5,
  duration: 0.12,
  volume: 0.5,
});

/** A rising arpeggio: C, E, G, C. */
const winTune: SoundNote[] = [523.25, 659.25, 783.99, 1046.5].map(
  (frequency, i) => ({
    wave: 'square',
    lowpass: 2200,
    frequency,
    duration: 0.14,
    delay: 0.15 + i * 0.11,
    volume: 0.35,
  }),
);

/** A falling line: G, E, C, G. */
const overTune: SoundNote[] = [392, 329.63, 261.63, 196].map(
  (frequency, i) => ({
    wave: 'sine',
    frequency,
    duration: 0.2,
    delay: 0.2 + i * 0.16,
    volume: 0.45,
  }),
);

/** The biggest tile this move made by merging, or 0 if nothing merged. */
function biggestMerge(state: GameState): number {
  let biggest = 0;
  for (const cells of state.board) {
    for (const tile of cells) {
      if (tile?.mergedFrom) biggest = Math.max(biggest, tile.value);
    }
  }
  return biggest;
}

/**
 * The sound for a move from `before` to `after`, or `undefined` for a move
 * that changed nothing. Slides swoosh; merges pop, higher for bigger tiles;
 * reaching 2048 plays a rising tune and losing a falling one.
 */
export function moveSound(
  before: GameState,
  after: GameState,
): SoundEffect | undefined {
  if (after === before) return undefined;
  const notes: SoundNote[] = [slide];
  const merged = biggestMerge(after);
  if (merged > 0) notes.push(pop(mergePitch(merged)));
  if (after.won && !before.won) notes.push(...winTune);
  if (after.over && !before.over) notes.push(...overTune);
  return notes;
}
