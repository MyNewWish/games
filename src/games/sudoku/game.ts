import type {
  GameContext,
  GameInstance,
  PointerPoint,
  SoundEffect,
  StorageSchema,
} from '../../platform';
import {
  difficulties,
  erase,
  hint,
  isGiven,
  notesAt,
  place,
  readDifficulty,
  resume,
  serialize,
  startGame,
  status,
  toggleNote,
  undo,
  valueAt,
  type Difficulty,
  type GameState,
} from './rules';
import { createCelebration, nextGroup } from './celebration';
import { boxOf, colOf, rowOf } from './grid';
import { difficultyNames, hintMessage } from './messages';
import { moveFeedback } from './move-feedback';
import { createPuzzleSource } from './puzzle-source';
import { noteSound, placeSound } from './sounds';
import {
  emptyStats,
  readStats,
  recordDrop,
  recordSolve,
  type Stats,
} from './stats';
import { createStatsDialog } from './stats-dialog';
import './sudoku.css';

/**
 * Version 1: one saved game per difficulty under `game:<difficulty>`, the
 * difficulty last picked under `level` and solved/dropped counts under `stats`.
 */
export const storage: StorageSchema = { version: 1 };

const gameKey = (difficulty: Difficulty) => `game:${difficulty}`;
/** The difficulty last picked. */
const levelKey = 'level';
/** Solved and dropped counts per difficulty. */
const statsKey = 'stats';

/** An empty board, shown while the first puzzle is being generated. */
const blankGame = (difficulty: Difficulty): GameState =>
  startGame(
    {
      givens: Array.from({ length: 81 }, () => 0),
      solution: Array.from({ length: 81 }, () => 0),
    },
    difficulty,
  );

const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
type Digit = (typeof digits)[number];

/** A digit key's action: enter it, or pick a difficulty after a solve. */
type DigitAction = `digit-${Digit}`;

type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'erase'
  | 'confirm'
  | 'notes'
  | 'hint'
  | DigitAction;

const digitActions: Readonly<Record<DigitAction, Digit>> = {
  'digit-1': 1,
  'digit-2': 2,
  'digit-3': 3,
  'digit-4': 4,
  'digit-5': 5,
  'digit-6': 6,
  'digit-7': 7,
  'digit-8': 8,
  'digit-9': 9,
};

const isDigitAction = (action: Action): action is DigitAction =>
  action in digitActions;

const keyMap: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  '0': 'erase',
  Backspace: 'erase',
  Delete: 'erase',
  n: 'notes',
  Enter: 'confirm',
  ' ': 'confirm',
  h: 'hint',
  ...Object.fromEntries(
    Object.entries(digitActions).map(([action, digit]) => [
      String(digit),
      action,
    ]),
  ),
};

function describeCell(
  state: GameState,
  index: number,
  clashes: readonly number[] = status(state).clashes,
): string {
  const where = `Row ${String(rowOf(index) + 1)}, column ${String(colOf(index) + 1)}`;
  const value = valueAt(state, index);
  if (value === 0) {
    const notes = notesAt(state, index);
    return notes.length === 0
      ? `${where}: empty`
      : `${where}: empty, notes ${notes.join(', ')}`;
  }
  const given = isGiven(state, index) ? ', given' : '';
  const clash = clashes.includes(index) ? ', clashes' : '';
  return `${where}: ${String(value)}${given}${clash}`;
}

/** The 3×3 pencil marks of an empty cell; blanks keep each digit in its place. */
const notesMarkup = (notes: readonly number[], highlight: number) =>
  `<span class="sudoku-notes" aria-hidden="true">${digits
    .map((digit) =>
      notes.includes(digit)
        ? `<span class="sudoku-note${digit === highlight ? ' sudoku-note-same' : ''}">${String(digit)}</span>`
        : '<span class="sudoku-note"></span>',
    )
    .join('')}</span>`;

/** The first empty cell, where the selection starts. */
const firstEmpty = (state: GameState) =>
  Math.max(
    0,
    state.givens.findIndex((_, index) => valueAt(state, index) === 0),
  );

function build(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'sudoku';
  root.innerHTML = `
    <div class="sudoku-bar">
      <div class="sudoku-levels" role="group" aria-label="Difficulty">
        ${difficulties
          .map(
            (level) =>
              `<button type="button" class="sudoku-button sudoku-level" data-level="${level}" aria-pressed="false">${difficultyNames[level]}</button>`,
          )
          .join('')}
      </div>
      <div class="sudoku-actions">
        <button type="button" class="sudoku-button sudoku-new">New puzzle</button>
        <button type="button" class="sudoku-button sudoku-stats-open" aria-haspopup="dialog">Stats</button>
      </div>
    </div>
    <p class="sudoku-hint-text"></p>
    <div class="sudoku-main">
      <div class="sudoku-area">
        <div class="sudoku-board" role="grid" aria-label="Sudoku grid">
          ${Array.from(
            { length: 9 },
            () =>
              `<div class="sudoku-row" role="row">${'<div class="sudoku-cell" role="gridcell"></div>'.repeat(9)}</div>`,
          ).join('')}
        </div>
        <div class="sudoku-generating" hidden>Generating…</div>
        <div class="sudoku-message" hidden>
          <p class="sudoku-message-text">Solved!</p>
          ${nextGroup()}
        </div>
      </div>
      <div class="sudoku-controls">
      <div class="sudoku-pad" role="group" aria-label="Number pad">
        ${digits
          .map(
            (digit) =>
              `<button type="button" class="sudoku-button sudoku-key" data-digit="${String(digit)}" aria-label="Enter ${String(digit)}">${String(digit)}</button>`,
          )
          .join('')}
        <button type="button" class="sudoku-button sudoku-key sudoku-erase" data-erase title="Erase (0, Backspace or Delete)">Erase</button>
      </div>
      <div class="sudoku-tools" role="group" aria-label="Tools">
        <button type="button" class="sudoku-button sudoku-tool sudoku-notes-toggle" aria-pressed="false" title="Notes (N)">Notes</button>
        <button type="button" class="sudoku-button sudoku-tool sudoku-undo" title="Undo (Ctrl+Z)">Undo</button>
        <button type="button" class="sudoku-button sudoku-tool sudoku-hint" title="Hint (H)">Hint</button>
      </div>
      </div>
    </div>
    <p class="sudoku-visually-hidden" aria-live="polite"></p>`;
  container.append(root);
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`Sudoku is missing ${selector}`);
    return element;
  };
  return {
    root,
    levels: find('.sudoku-levels'),
    levelButtons: [...root.querySelectorAll<HTMLElement>('[data-level]')],
    generating: find('.sudoku-generating'),
    newPuzzle: find('.sudoku-new'),
    board: find('.sudoku-board'),
    cells: [...root.querySelectorAll<HTMLElement>('.sudoku-cell')],
    message: find('.sudoku-message'),
    statsOpen: find('.sudoku-stats-open'),
    /** Everything behind a dialog, made inert while it's open. */
    behind: [
      find('.sudoku-bar'),
      find('.sudoku-hint-text'),
      find('.sudoku-main'),
    ],
    pad: find('.sudoku-pad'),
    notesToggle: find('.sudoku-notes-toggle'),
    undo: find('.sudoku-undo'),
    hint: find('.sudoku-hint'),
    hintText: find('.sudoku-hint-text'),
    announcer: find('[aria-live]'),
  };
}

export function mount(container: HTMLElement, ctx: GameContext): GameInstance {
  const ui = build(container);
  /** Aborted on unmount, removing every DOM listener added here. */
  const listeners = new AbortController();
  const { signal } = listeners;
  const puzzles = createPuzzleSource();
  let difficulty: Difficulty =
    readDifficulty(ctx.storage.get(levelKey)) ?? 'easy';
  const resumed = resume(ctx.storage.get(gameKey(difficulty)), difficulty);
  let state = resumed ?? blankGame(difficulty);
  let selected = firstEmpty(state);
  /** True while a new puzzle is being made; the board takes no input. */
  let generating = false;
  /** Digits from the pad or keys toggle notes instead of filling the cell. */
  let notesMode = false;
  /** The cell the last hint pointed at, highlighted until the next action. */
  let hinted: number | undefined;
  let stats = readStats(ctx.storage.get(statsKey));

  const statsDialog = createStatsDialog({
    opener: ui.statsOpen,
    behind: ui.behind,
    onReset: () => {
      setStats(emptyStats());
      ui.announcer.textContent = 'Stats reset.';
    },
    signal,
  });
  /** The milestone page; it shows instead of the win panel. */
  const celebration = createCelebration({
    onDismiss: () => {
      render();
      focusNext();
    },
    signal,
  });
  ui.announcer.before(statsDialog.element, celebration.element);
  const nextButtons = [...ui.root.querySelectorAll<HTMLElement>('[data-next]')];

  const save = () => {
    if (generating) return;
    ctx.storage.set(gameKey(state.difficulty), { ...serialize(state) });
  };

  const setStats = (next: Stats) => {
    stats = next;
    ctx.storage.set(statsKey, stats);
    statsDialog.update(stats);
  };

  const solved = () => status(state).solved;

  /** Whether a difficulty has a saved game in progress to continue. */
  const canContinue = (level: Difficulty) =>
    level === state.difficulty
      ? !solved()
      : resume(ctx.storage.get(gameKey(level)), level) !== undefined;

  /** Labels the win panel's buttons: Next, or Continue for a saved game. */
  const renderNext = () => {
    nextButtons.forEach((button) => {
      const level = readDifficulty(button.dataset.next);
      if (!level) return;
      const label = canContinue(level) ? 'Continue' : 'Next';
      const primary = level === state.difficulty;
      button.classList.toggle('sudoku-primary', primary);
      button.setAttribute(
        'aria-label',
        `${label} ${difficultyNames[level]} puzzle`,
      );
      const text = button.querySelector('.sudoku-next-label');
      if (text) text.textContent = label;
    });
  };

  const render = () => {
    const { clashes, hasMove } = status(state);
    const selectedValue = valueAt(state, selected);
    const sees = (index: number) =>
      rowOf(index) === rowOf(selected) ||
      colOf(index) === colOf(selected) ||
      boxOf(index) === boxOf(selected);
    ui.cells.forEach((cell, index) => {
      const value = valueAt(state, index);
      const notes = value === 0 ? notesAt(state, index) : [];
      if (notes.length > 0) cell.innerHTML = notesMarkup(notes, selectedValue);
      else cell.textContent = value === 0 ? '' : String(value);
      cell.dataset.kind = isGiven(state, index)
        ? 'given'
        : value === 0
          ? 'empty'
          : 'entry';
      cell.classList.toggle('sudoku-selected', index === selected);
      cell.classList.toggle('sudoku-peer', index !== selected && sees(index));
      cell.classList.toggle(
        'sudoku-same',
        value !== 0 && value === selectedValue,
      );
      cell.classList.toggle('sudoku-clash', clashes.includes(index));
      cell.classList.toggle('sudoku-hinted', index === hinted);

      cell.setAttribute('aria-selected', String(index === selected));
      cell.setAttribute('aria-label', describeCell(state, index, clashes));
    });
    ui.levelButtons.forEach((button) => {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.level === difficulty),
      );
    });
    ui.root.dataset.solved = String(solved());
    ui.root.dataset.generating = String(generating);
    ui.board.setAttribute('aria-busy', String(generating));
    ui.generating.hidden = !generating;
    ui.root.classList.toggle('sudoku-notes-mode', notesMode);
    ui.notesToggle.setAttribute('aria-pressed', String(notesMode));
    ui.undo.toggleAttribute('disabled', generating || !hasMove || solved());
    const won = !generating && solved();
    if (!won) celebration.hide();
    ui.message.hidden = !won || celebration.isOpen();
    const dialogOpen = celebration.isOpen() || statsDialog.isOpen();
    ui.behind.forEach((element) => {
      element.inert = dialogOpen;
    });
    if (won) renderNext();
  };

  /** The button that plays on at the solved difficulty, in the panel showing. */
  const focusNext = () => {
    const panel = celebration.isOpen() ? celebration.element : ui.message;
    panel
      .querySelector<HTMLElement>(`[data-next="${state.difficulty}"]`)
      ?.focus();
  };

  const clearHint = () => {
    hinted = undefined;
    ui.hintText.textContent = '';
  };

  /** Makes a move, with the sound and announcement `moveFeedback` picks. */
  const apply = (next: GameState, sound?: SoundEffect) => {
    if (generating || next === state || solved()) return;
    clearHint();
    const before = status(state);
    state = next;
    const after = status(state);
    const solve = after.solved
      ? recordSolve(stats, state.difficulty)
      : undefined;
    if (solve) setStats(solve.stats);
    const feedback = moveFeedback({
      before,
      after,
      digit: valueAt(state, selected),
      sound,
      difficulty: state.difficulty,
      milestone: solve?.milestone,
    });
    if (feedback.sound) ctx.sound.play(feedback.sound);
    if (feedback.announcement !== undefined) {
      ui.announcer.textContent = feedback.announcement;
    }
    if (solve?.milestone) celebration.show(solve.milestone, stats);
    render();
    save();
    if (after.solved) focusNext();
  };

  const enter = (digit: number) => {
    if (notesMode) apply(toggleNote(state, selected, digit), noteSound);
    else apply(place(state, selected, digit), placeSound(digit));
  };

  const toggleNotesMode = () => {
    if (generating || solved()) return;
    notesMode = !notesMode;
    ui.announcer.textContent = notesMode ? 'Notes on.' : 'Notes off.';
    render();
  };

  const takeBack = () => {
    if (generating || solved() || !status(state).hasMove) return;
    apply(undo(state));
    ui.announcer.textContent = `Undone. ${describeCell(state, selected)}`;
  };

  /** Ctrl+Z (Cmd+Z on a Mac): the input kit skips keys with Ctrl or Cmd held. */
  const onUndoKey = (event: KeyboardEvent) => {
    const command = event.ctrlKey || event.metaKey;
    if (!command || event.altKey || event.shiftKey) return;
    if (event.key.toLowerCase() !== 'z') return;
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        '[role="dialog"], [role="alertdialog"], input, textarea, select, [contenteditable="true"]',
      )
    ) {
      return;
    }
    event.preventDefault();
    ui.root.classList.add('sudoku-keyboard');
    takeBack();
  };
  const clear = () => {
    apply(erase(state, selected), noteSound);
  };

  const showHint = () => {
    if (generating || solved()) return;
    const result = hint(state);
    if (!result.hint) return;
    const { index } = result.hint;
    const message = hintMessage(result.hint);
    selected = index;
    if (result.hint.kind === 'fill')
      apply(result.state, placeSound(result.hint.digit));
    if (solved()) return;
    hinted = index;
    ui.hintText.textContent = message;
    ui.announcer.textContent =
      result.hint.kind === 'fill'
        ? `Hint for ${describeCell(state, index)}. ${message}`
        : message;
    render();
  };

  /** Makes a new puzzle off the main thread, showing "Generating…" meanwhile. */
  const generate = (level: Difficulty) => {
    clearHint();
    generating = true;
    notesMode = false;
    ui.announcer.textContent = `Generating a ${difficultyNames[level]} puzzle…`;
    render();
    puzzles.request(level, (puzzle) => {
      generating = false;
      state = startGame(puzzle, level);
      selected = firstEmpty(state);
      ui.announcer.textContent = `New ${difficultyNames[level]} puzzle.`;
      render();
      save();
    });
  };

  /**
   * New puzzle (or the play bar's Restart): gives up on the current one, which
   * counts as dropped if the player made a move in it.
   */
  const startOver = () => {
    if (!generating && !solved()) {
      setStats(recordDrop(stats, state.difficulty, status(state).hasMove));
      // A reload mid-generation must not bring the dropped puzzle back.
      ctx.storage.remove(gameKey(state.difficulty));
    }
    generate(difficulty);
  };

  /** Switches difficulty: resumes its saved game, or starts one. */
  const switchTo = (level: Difficulty) => {
    if (level === difficulty) return;
    open(level);
  };

  /** Picks the next puzzle after a solve: continues a saved game or starts one. */
  const pickNext = (level: Difficulty) => {
    if (generating || !solved()) return;
    celebration.hide();
    open(level);
  };

  /** Opens a difficulty: resumes its saved game, or starts one. */
  const open = (level: Difficulty) => {
    save();
    difficulty = level;
    ctx.storage.set(levelKey, level);
    const saved = resume(ctx.storage.get(gameKey(level)), level);
    if (!saved) {
      generate(level);
      return;
    }
    puzzles.cancel();
    clearHint();
    generating = false;
    notesMode = false;
    state = saved;
    selected = firstEmpty(state);
    ui.announcer.textContent = `${difficultyNames[level]} puzzle resumed.`;
    render();
  };

  const select = (index: number) => {
    if (generating) return;
    clearHint();
    selected = index;
    render();
    ui.announcer.textContent = describeCell(state, index);
  };

  const cellAt = (point: PointerPoint): number | undefined => {
    const size = ui.board.clientWidth / 9;
    if (size <= 0) return undefined;
    // Points are measured from the board's outer edge, borders included.
    const row = Math.floor((point.y - ui.board.clientTop) / size);
    const col = Math.floor((point.x - ui.board.clientLeft) / size);
    if (row < 0 || col < 0 || row > 8 || col > 8) return undefined;
    return row * 9 + col;
  };

  ctx.input.onPointer(ui.board, {
    down(point) {
      ui.root.classList.remove('sudoku-keyboard');
      const index = cellAt(point);
      if (index !== undefined && !solved()) select(index);
    },
  });

  const move = (rows: number, cols: number) => {
    const row = (rowOf(selected) + rows + 9) % 9;
    const col = (colOf(selected) + cols + 9) % 9;
    select(row * 9 + col);
  };

  ctx.input.onKeys(keyMap, (action) => {
    ui.root.classList.add('sudoku-keyboard');
    if (generating || statsDialog.isOpen()) return;
    if (solved()) {
      if (action === 'confirm') pickNext(state.difficulty);
      if (isDigitAction(action)) {
        const pick = difficulties[digitActions[action] - 1];
        if (pick) pickNext(pick);
      }
      return;
    }
    if (action === 'up') move(-1, 0);
    else if (action === 'down') move(1, 0);
    else if (action === 'left') move(0, -1);
    else if (action === 'right') move(0, 1);
    else if (action === 'erase') clear();
    else if (action === 'notes') toggleNotesMode();
    else if (action === 'hint') showHint();
    else if (isDigitAction(action)) enter(digitActions[action]);
  });

  const onPad = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-digit], [data-erase]',
    );
    if (!button) return;
    if (button.dataset.digit !== undefined) enter(Number(button.dataset.digit));
    else clear();
  };
  const onLevel = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-level]',
    );
    const level = readDifficulty(button?.dataset.level);
    if (level) switchTo(level);
  };
  const onNext = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-next]',
    );
    const level = readDifficulty(button?.dataset.next);
    if (level) pickNext(level);
  };

  statsDialog.update(stats);
  const on = { signal };
  ui.levels.addEventListener('click', onLevel, on);
  ui.pad.addEventListener('click', onPad, on);
  ui.newPuzzle.addEventListener('click', startOver, on);
  ui.notesToggle.addEventListener('click', toggleNotesMode, on);
  ui.undo.addEventListener('click', takeBack, on);
  ui.hint.addEventListener('click', showHint, on);
  window.addEventListener('keydown', onUndoKey, on);
  ui.root.querySelectorAll('.sudoku-next').forEach((group) => {
    group.addEventListener('click', onNext, on);
  });

  render();
  if (resumed) save();
  else generate(difficulty);

  return {
    unmount() {
      puzzles.dispose();
      listeners.abort();
      save();
      ui.root.remove();
    },
    restart: startOver,
    pause: save,
  };
}
