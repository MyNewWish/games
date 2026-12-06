import type {
  GameContext,
  GameInstance,
  PointerPoint,
  SoundEffect,
  StorageSchema,
} from '../../platform';
import {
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
  type Status,
  type Unit,
} from './rules';
import { createPuzzleSource } from './puzzle-source';
import {
  clashSound,
  noteSound,
  placeSound,
  fanfareSound,
  unitSound,
  winSound,
} from './sounds';
import {
  emptyStats,
  readStats,
  recordDrop,
  recordSolve,
  type Milestone,
  type Stats,
} from './stats';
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

const difficultyList: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/** An empty board, shown while the first puzzle is being generated. */
const blankGame = (difficulty: Difficulty): GameState =>
  startGame(
    {
      givens: Array.from({ length: 81 }, () => 0),
      solution: Array.from({ length: 81 }, () => 0),
    },
    difficulty,
  );

const difficultyNames: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'erase'
  | 'confirm'
  | 'notes'
  | 'hint'
  | `digit-${number}`;

const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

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
    digits.map((digit) => [String(digit), `digit-${String(digit)}`]),
  ),
};

const rowOf = (index: number) => Math.floor(index / 9);
const colOf = (index: number) => index % 9;
const boxOf = (index: number) =>
  Math.floor(rowOf(index) / 3) * 3 + Math.floor(colOf(index) / 3);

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

const unitName = (unit: Unit) =>
  `${unit.kind === 'row' ? 'Row' : unit.kind === 'column' ? 'Column' : 'Box'} ${String(unit.index + 1)}`;

/** Units complete after a move but not before it. */
const newlyCompleted = (before: Status, after: Status) =>
  after.completed.filter(
    (unit) =>
      !before.completed.some(
        (old) => old.kind === unit.kind && old.index === unit.index,
      ),
  );

/** The 3×3 pencil marks of an empty cell; blanks keep each digit in its place. */
const notesMarkup = (notes: readonly number[], highlight: number) =>
  `<span class="sudoku-notes" aria-hidden="true">${digits
    .map((digit) =>
      notes.includes(digit)
        ? `<span class="sudoku-note${digit === highlight ? ' sudoku-note-same' : ''}">${String(digit)}</span>`
        : '<span class="sudoku-note"></span>',
    )
    .join('')}</span>`;

/** Signal-style dots: ●○○ for Easy, ●●○ for Medium, ●●● for Hard. */
const signal = (level: Difficulty) => {
  const lit = difficultyList.indexOf(level) + 1;
  return `<span class="sudoku-signal" aria-hidden="true">${[1, 2, 3]
    .map(
      (dot) =>
        `<span class="sudoku-signal-dot" data-lit="${String(dot <= lit)}"></span>`,
    )
    .join('')}</span>`;
};

/** The solved/dropped table, one row per difficulty. */
const statsRows = (stats: Stats) =>
  difficultyList
    .map(
      (level) =>
        `<tr><th scope="row">${signal(level)}${difficultyNames[level]}</th><td>${String(stats[level].solved)}</td><td>${String(stats[level].dropped)}</td></tr>`,
    )
    .join('');

/** The icon + Next/Continue buttons offered after a solve, keys 1, 2 and 3. */
const nextGroup = () =>
  `<div class="sudoku-next" role="group" aria-label="Next puzzle">${difficultyList
    .map(
      (level, index) =>
        `<button type="button" class="sudoku-button sudoku-next-button" data-next="${level}" title="${difficultyNames[level]} (${String(index + 1)})">${signal(level)}<span class="sudoku-next-label"></span></button>`,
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
        ${difficultyList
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
    <div class="sudoku-stats" role="dialog" aria-modal="true" aria-labelledby="sudoku-stats-title" hidden>
      <div class="sudoku-stats-card">
        <h2 class="sudoku-stats-title" id="sudoku-stats-title">Stats</h2>
        <table class="sudoku-stats-table">
          <thead><tr><th scope="col">Difficulty</th><th scope="col">Solved</th><th scope="col">Dropped</th></tr></thead>
          <tbody></tbody>
        </table>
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
    </div>
    <div class="sudoku-celebration" role="dialog" aria-modal="true" aria-labelledby="sudoku-celebration-title" hidden>
      <div class="sudoku-confetti" aria-hidden="true"></div>
      <div class="sudoku-celebration-card">
        <h2 class="sudoku-celebration-title" id="sudoku-celebration-title"></h2>
        <table class="sudoku-stats-table">
          <thead><tr><th scope="col">Difficulty</th><th scope="col">Solved</th><th scope="col">Dropped</th></tr></thead>
          <tbody></tbody>
        </table>
        ${nextGroup()}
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
    nextGroups: [...root.querySelectorAll<HTMLElement>('.sudoku-next')],
    celebration: find('.sudoku-celebration'),
    celebrationTitle: find('.sudoku-celebration-title'),
    celebrationBody: find('.sudoku-celebration tbody'),
    confetti: find('.sudoku-confetti'),
    nextButtons: [...root.querySelectorAll<HTMLElement>('[data-next]')],
    statsOpen: find('.sudoku-stats-open'),
    stats: find('.sudoku-stats'),
    statsBody: find('.sudoku-stats tbody'),
    statsReset: find('.sudoku-stats-reset'),
    statsClose: find('.sudoku-stats-close'),
    confirm: find('.sudoku-stats-confirm'),
    confirmYes: find('.sudoku-stats-confirm-yes'),
    confirmNo: find('.sudoku-stats-confirm-no'),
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
  /** The milestone being celebrated; its page shows instead of the win panel. */
  let celebrating: Milestone | undefined;

  const save = () => {
    if (generating) return;
    ctx.storage.set(gameKey(state.difficulty), { ...serialize(state) });
  };

  const setStats = (next: Stats) => {
    stats = next;
    ctx.storage.set(statsKey, stats);
    ui.statsBody.innerHTML = statsRows(stats);
  };

  const solved = () => status(state).solved;

  /** Whether a difficulty has a saved game in progress to continue. */
  const canContinue = (level: Difficulty) =>
    level === state.difficulty
      ? !solved()
      : resume(ctx.storage.get(gameKey(level)), level) !== undefined;

  /** Labels the win panel's buttons: Next, or Continue for a saved game. */
  const renderNext = () => {
    ui.nextButtons.forEach((button) => {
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
    if (!won) celebrating = undefined;
    ui.message.hidden = !won || celebrating !== undefined;
    ui.celebration.hidden = celebrating === undefined;
    const dialogOpen = celebrating !== undefined || !ui.stats.hidden;
    ui.behind.forEach((element) => {
      element.inert = dialogOpen;
    });
    if (won) renderNext();
  };

  /** The button that plays on at the solved difficulty, in the panel showing. */
  const focusNext = () => {
    const panel = celebrating ? ui.celebration : ui.message;
    panel
      .querySelector<HTMLElement>(`[data-next="${state.difficulty}"]`)
      ?.focus();
  };

  /** Shows the celebration page instead of the win panel, with a fanfare. */
  const reachMilestone = (milestone: Milestone) => {
    celebrating = milestone;
    ui.celebration.dataset.kind = milestone.kind;
    ui.celebrationTitle.textContent = `${String(milestone.solved)} puzzles solved!`;
    ui.celebrationBody.innerHTML = statsRows(stats);
    ui.confetti.innerHTML = confettiMarkup(milestone.kind);
    ui.announcer.textContent = `${String(milestone.solved)} puzzles solved! ${ui.announcer.textContent}`;
  };

  /** Escape leaves the celebration page for the plain win panel. */
  const onCelebrationKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    celebrating = undefined;
    ui.confetti.innerHTML = '';
    render();
    focusNext();
  };

  const clearHint = () => {
    hinted = undefined;
    ui.hintText.textContent = '';
  };

  /**
   * Makes a move. Its own sound plays unless something bigger happened: a
   * solve, a new clash or a completed row, column or box. A move without a
   * sound (undo) stays quiet.
   */
  const apply = (next: GameState, sound?: SoundEffect) => {
    if (generating || next === state || solved()) return;
    clearHint();
    const before = status(state);
    state = next;
    const after = status(state);
    const completed = newlyCompleted(before, after);
    const digit = String(valueAt(state, selected));
    if (after.solved) {
      const result = recordSolve(stats, state.difficulty);
      setStats(result.stats);
      ctx.sound.play(
        result.milestone ? fanfareSound(result.milestone.kind) : winSound,
      );
      ui.announcer.textContent = `Solved! Press 1, 2 or 3 for an Easy, Medium or Hard puzzle, or Enter for ${difficultyNames[state.difficulty]}.`;
      if (result.milestone) reachMilestone(result.milestone);
    } else if (!sound) {
      // Undo: no sound.
    } else if (after.clashes.some((cell) => !before.clashes.includes(cell))) {
      ctx.sound.play(clashSound);
      ui.announcer.textContent = `${digit} clashes with another ${digit}.`;
    } else if (completed.length > 0) {
      ctx.sound.play(unitSound);
      ui.announcer.textContent = `${completed.map(unitName).join(', ')} complete.`;
    } else {
      ctx.sound.play(sound);
    }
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
    const { index, message } = result.hint;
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
    celebrating = undefined;
    ui.confetti.innerHTML = '';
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
    if (generating || !ui.stats.hidden) return;
    if (solved()) {
      if (action === 'confirm') pickNext(state.difficulty);
      const pick = difficultyList[Number(action.slice(6)) - 1];
      if (action.startsWith('digit-') && pick) pickNext(pick);
      return;
    }
    if (action === 'up') move(-1, 0);
    else if (action === 'down') move(1, 0);
    else if (action === 'left') move(0, -1);
    else if (action === 'right') move(0, 1);
    else if (action === 'erase') clear();
    else if (action === 'notes') toggleNotesMode();
    else if (action === 'hint') showHint();
    else if (action.startsWith('digit-')) enter(Number(action.slice(6)));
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

  const showStats = (visible: boolean) => {
    ui.stats.hidden = !visible;
    ui.confirm.hidden = true;
    ui.behind.forEach((element) => {
      element.inert = visible;
    });
    (visible ? ui.statsClose : ui.statsOpen).focus();
  };
  const openStats = () => {
    showStats(true);
  };
  const closeStats = () => {
    showStats(false);
  };
  const askReset = () => {
    ui.confirm.hidden = false;
    ui.confirmNo.focus();
  };
  const cancelReset = () => {
    ui.confirm.hidden = true;
    ui.statsReset.focus();
  };
  const resetStats = () => {
    setStats(emptyStats());
    ui.confirm.hidden = true;
    ui.statsClose.focus();
    ui.announcer.textContent = 'Stats reset.';
  };
  const onStatsKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (ui.confirm.hidden) closeStats();
    else cancelReset();
  };

  ui.statsBody.innerHTML = statsRows(stats);
  ui.levels.addEventListener('click', onLevel);
  ui.pad.addEventListener('click', onPad);
  ui.newPuzzle.addEventListener('click', startOver);
  ui.notesToggle.addEventListener('click', toggleNotesMode);
  ui.undo.addEventListener('click', takeBack);
  ui.hint.addEventListener('click', showHint);
  window.addEventListener('keydown', onUndoKey);
  ui.nextGroups.forEach((group) => {
    group.addEventListener('click', onNext);
  });
  ui.celebration.addEventListener('keydown', onCelebrationKey);
  ui.statsOpen.addEventListener('click', openStats);
  ui.statsClose.addEventListener('click', closeStats);
  ui.statsReset.addEventListener('click', askReset);
  ui.confirmNo.addEventListener('click', cancelReset);
  ui.confirmYes.addEventListener('click', resetStats);
  ui.stats.addEventListener('keydown', onStatsKey);

  render();
  if (resumed) save();
  else generate(difficulty);

  return {
    unmount() {
      puzzles.dispose();
      ui.levels.removeEventListener('click', onLevel);
      ui.pad.removeEventListener('click', onPad);
      ui.newPuzzle.removeEventListener('click', startOver);
      ui.notesToggle.removeEventListener('click', toggleNotesMode);
      ui.undo.removeEventListener('click', takeBack);
      ui.hint.removeEventListener('click', showHint);
      window.removeEventListener('keydown', onUndoKey);
      ui.nextGroups.forEach((group) => {
        group.removeEventListener('click', onNext);
      });
      ui.celebration.removeEventListener('keydown', onCelebrationKey);
      ui.statsOpen.removeEventListener('click', openStats);
      ui.statsClose.removeEventListener('click', closeStats);
      ui.statsReset.removeEventListener('click', askReset);
      ui.confirmNo.removeEventListener('click', cancelReset);
      ui.confirmYes.removeEventListener('click', resetStats);
      ui.stats.removeEventListener('keydown', onStatsKey);
      save();
      ui.root.remove();
    },
    restart: startOver,
    pause: save,
  };
}
