import type { SoundEffect } from '../../platform';
import { difficultyNames, unitName } from './messages.ts';
import type { Difficulty, Status } from './rules.ts';
import { clashSound, fanfareSound, unitSound, winSound } from './sounds.ts';
import type { Milestone } from './stats.ts';

export interface Move {
  /** The game's status before and after the move. */
  readonly before: Status;
  readonly after: Status;
  /** The digit in the selected cell after the move. */
  readonly digit: number;
  /** The move's own sound; none for an undo. */
  readonly sound?: SoundEffect | undefined;
  readonly difficulty: Difficulty;
  /** The milestone a solve reached, if any. */
  readonly milestone?: Milestone | undefined;
}

/** What to play and say after a move; either may be missing. */
export interface MoveFeedback {
  readonly sound?: SoundEffect;
  readonly announcement?: string;
}

/**
 * The move's own sound plays unless something bigger happened: a solve, a
 * new clash or a completed row, column or box. A move without a sound (undo)
 * stays quiet unless it solves the puzzle.
 */
export function moveFeedback(move: Move): MoveFeedback {
  const { before, after, milestone } = move;
  if (after.solved) {
    const solved = `Solved! Press 1, 2 or 3 for an Easy, Medium or Hard puzzle, or Enter for ${difficultyNames[move.difficulty]}.`;
    return milestone
      ? {
          sound: fanfareSound(milestone.kind),
          announcement: `${String(milestone.solved)} puzzles solved! ${solved}`,
        }
      : { sound: winSound, announcement: solved };
  }
  if (!move.sound) return {};
  if (after.clashes.some((cell) => !before.clashes.includes(cell))) {
    const digit = String(move.digit);
    return {
      sound: clashSound,
      announcement: `${digit} clashes with another ${digit}.`,
    };
  }
  const completed = after.completed.filter(
    (unit) =>
      !before.completed.some(
        (old) => old.kind === unit.kind && old.index === unit.index,
      ),
  );
  if (completed.length > 0) {
    return {
      sound: unitSound,
      announcement: `${completed.map(unitName).join(', ')} complete.`,
    };
  }
  return { sound: move.sound };
}
