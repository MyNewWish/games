import { difficultyNames } from './messages';
import { difficulties } from './rules';
import type { Milestone, Stats } from './stats';
import { elementFrom, signalDots, statsRows, statsTable } from './stats-dialog';

/**
 * The icon + Next/Continue buttons offered after a solve, keys 1, 2 and 3:
 * on the win panel and on the celebration page.
 */
export const nextGroup = () =>
  `<div class="sudoku-next" role="group" aria-label="Next puzzle">${difficulties
    .map(
      (level, index) =>
        `<button type="button" class="sudoku-button sudoku-next-button" data-next="${level}" title="${difficultyNames[level]} (${String(index + 1)})">${signalDots(level)}<span class="sudoku-next-label"></span></button>`,
    )
    .join('')}</div>`;

/** Confetti for the celebration page; a big milestone gets more, for longer. */
const confettiMarkup = (kind: Milestone['kind']) => {
  const pieces = kind === 'big' ? 90 : 45;
  const spread = kind === 'big' ? 4 : 1.2;
  const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
  const seconds = (value: number) => `${value.toFixed(2)}s`;
  return Array.from({ length: pieces }, (_, index) => {
    const style = [
      `--sudoku-x: ${percent(Math.random())}`,
      `--sudoku-y: ${percent(Math.random() * 0.9)}`,
      `--sudoku-drift: ${String(Math.round((Math.random() - 0.5) * 120))}px`,
      `--sudoku-spin: ${String(Math.round(360 + Math.random() * 720))}deg`,
      `--sudoku-delay: ${seconds(Math.random() * spread)}`,
      `--sudoku-fall: ${seconds(2.2 + Math.random() * 1.6)}`,
    ].join('; ');
    return `<span class="sudoku-confetti-piece" data-color="${String(index % 5)}" style="${style}"></span>`;
  }).join('');
};

export interface Celebration {
  readonly element: HTMLElement;
  /** True while a milestone is being celebrated. */
  isOpen(): boolean;
  /** Shows the page for a milestone, with the stats it was reached at. */
  show(milestone: Milestone, stats: Stats): void;
  hide(): void;
}

export interface CelebrationOptions {
  /** Escape closed the page, for the plain win panel. */
  readonly onDismiss: () => void;
  /** Removes the page's listeners when aborted. */
  readonly signal: AbortSignal;
}

/** The milestone page shown instead of the win panel: a title, stats and confetti. */
export function createCelebration(options: CelebrationOptions): Celebration {
  const element = elementFrom(`
    <div class="sudoku-celebration" role="dialog" aria-modal="true" aria-labelledby="sudoku-celebration-title" hidden>
      <div class="sudoku-confetti" aria-hidden="true"></div>
      <div class="sudoku-celebration-card">
        <h2 class="sudoku-celebration-title" id="sudoku-celebration-title"></h2>
        ${statsTable}
        ${nextGroup()}
      </div>
    </div>`);
  const find = (selector: string) => {
    const found = element.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Sudoku is missing ${selector}`);
    return found;
  };
  const title = find('.sudoku-celebration-title');
  const body = find('tbody');
  const confetti = find('.sudoku-confetti');

  const hide = () => {
    element.hidden = true;
    confetti.innerHTML = '';
  };

  element.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      hide();
      options.onDismiss();
    },
    { signal: options.signal },
  );

  return {
    element,
    isOpen: () => !element.hidden,
    show(milestone, stats) {
      element.dataset.kind = milestone.kind;
      title.textContent = `${String(milestone.solved)} puzzles solved!`;
      body.innerHTML = statsRows(stats);
      confetti.innerHTML = confettiMarkup(milestone.kind);
      element.hidden = false;
    },
    hide,
  };
}
