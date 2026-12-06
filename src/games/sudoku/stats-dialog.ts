import { difficultyNames } from './messages';
import { difficulties, type Difficulty } from './rules';
import type { Stats } from './stats';

/** Signal-style dots: ●○○ for Easy, ●●○ for Medium, ●●● for Hard. */
export const signalDots = (level: Difficulty) => {
  const lit = difficulties.indexOf(level) + 1;
  return `<span class="sudoku-signal" aria-hidden="true">${[1, 2, 3]
    .map(
      (dot) =>
        `<span class="sudoku-signal-dot" data-lit="${String(dot <= lit)}"></span>`,
    )
    .join('')}</span>`;
};

/** The solved/dropped table, its rows filled in by `statsRows`. */
export const statsTable = `<table class="sudoku-stats-table">
  <thead><tr><th scope="col">Difficulty</th><th scope="col">Solved</th><th scope="col">Dropped</th></tr></thead>
  <tbody></tbody>
</table>`;

/** The solved/dropped table's rows, one per difficulty. */
export const statsRows = (stats: Stats) =>
  difficulties
    .map(
      (level) =>
        `<tr><th scope="row">${signalDots(level)}${difficultyNames[level]}</th><td>${String(stats[level].solved)}</td><td>${String(stats[level].dropped)}</td></tr>`,
    )
    .join('');

/** Makes an element from markup with one root element. */
export function elementFrom(markup: string): HTMLElement {
  const holder = document.createElement('div');
  holder.innerHTML = markup.trim();
  const element = holder.firstElementChild;
  if (!(element instanceof HTMLElement)) throw new Error('Sudoku: bad markup');
  return element;
}

export interface StatsDialog {
  readonly element: HTMLElement;
  isOpen(): boolean;
  /** Shows new counts. */
  update(stats: Stats): void;
}

export interface StatsDialogOptions {
  /** The Stats button, which opens the dialog and gets focus back. */
  readonly opener: HTMLElement;
  /** Everything behind the dialog, made inert while it's open. */
  readonly behind: readonly HTMLElement[];
  /** The player confirmed Reset stats. */
  readonly onReset: () => void;
  /** Removes the dialog's listeners when aborted. */
  readonly signal: AbortSignal;
}

/**
 * The Stats dialog: solved and dropped puzzles per difficulty, with a reset
 * that asks first. Escape closes the question, then the dialog.
 */
export function createStatsDialog(options: StatsDialogOptions): StatsDialog {
  const { opener, behind, onReset, signal } = options;
  const element = elementFrom(`
    <div class="sudoku-stats" role="dialog" aria-modal="true" aria-labelledby="sudoku-stats-title" hidden>
      <div class="sudoku-stats-card">
        <h2 class="sudoku-stats-title" id="sudoku-stats-title">Stats</h2>
        ${statsTable}
        <div class="sudoku-stats-actions">
          <button type="button" class="sudoku-button sudoku-stats-reset">Reset stats</button>
          <button type="button" class="sudoku-button sudoku-stats-close">Close</button>
        </div>
        <div class="sudoku-stats-confirm" role="alertdialog" aria-labelledby="sudoku-stats-confirm-text" hidden>
          <p id="sudoku-stats-confirm-text">Reset all stats? This can't be undone.</p>
          <div class="sudoku-stats-actions">
            <button type="button" class="sudoku-button sudoku-stats-confirm-yes">Reset</button>
            <button type="button" class="sudoku-button sudoku-stats-confirm-no">Cancel</button>
          </div>
        </div>
      </div>
    </div>`);
  const find = (selector: string) => {
    const found = element.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Sudoku is missing ${selector}`);
    return found;
  };
  const body = find('tbody');
  const reset = find('.sudoku-stats-reset');
  const close = find('.sudoku-stats-close');
  const confirm = find('.sudoku-stats-confirm');
  const confirmYes = find('.sudoku-stats-confirm-yes');
  const confirmNo = find('.sudoku-stats-confirm-no');

  const show = (visible: boolean) => {
    element.hidden = !visible;
    confirm.hidden = true;
    behind.forEach((part) => {
      part.inert = visible;
    });
    (visible ? close : opener).focus();
  };
  const cancelReset = () => {
    confirm.hidden = true;
    reset.focus();
  };

  opener.addEventListener(
    'click',
    () => {
      show(true);
    },
    { signal },
  );
  close.addEventListener(
    'click',
    () => {
      show(false);
    },
    { signal },
  );
  reset.addEventListener(
    'click',
    () => {
      confirm.hidden = false;
      confirmNo.focus();
    },
    { signal },
  );
  confirmNo.addEventListener('click', cancelReset, { signal });
  confirmYes.addEventListener(
    'click',
    () => {
      onReset();
      confirm.hidden = true;
      close.focus();
    },
    { signal },
  );
  element.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (confirm.hidden) show(false);
      else cancelReset();
    },
    { signal },
  );

  return {
    element,
    isOpen: () => !element.hidden,
    update(stats) {
      body.innerHTML = statsRows(stats);
    },
  };
}
