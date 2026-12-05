import type { GameContext, GameInstance, PointerPoint } from '../../platform';
import {
  brokenCages,
  cageMet,
  clear,
  conflicts,
  enter,
  generatePuzzle,
  isSolved,
  newGame,
  redo,
  resetPuzzle,
  restore,
  serialize,
  toggleNote,
  undo,
  type Cage,
  type Cell,
  type GameState,
} from './rules';
import {
  cageSound,
  clearSound,
  conflictSound,
  enterSound,
  noteSound,
  solvedSound,
  undoSound,
} from './sounds';
import './mathdoku.css';

const GAME_KEY = 'game';
const SIZE_KEY = 'size';
const STATS_KEY = 'stats';

const sizes = [4, 5, 6, 7] as const;
type Size = (typeof sizes)[number];

const isSize = (value: unknown): value is Size => sizes.includes(value as Size);

type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'clear'
  | 'notes'
  | 'undo'
  | 'redo'
  | `digit-${number}`
  | `note-${number}`;

/** Shift + a digit, on a US keyboard, gives these keys. */
const shifted = ['!', '@', '#', '$', '%', '^', '&'];

const keyMap: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  Backspace: 'clear',
  Delete: 'clear',
  '0': 'clear',
  n: 'notes',
  z: 'undo',
  y: 'redo',
  ...Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [
      String(i + 1),
      `digit-${String(i + 1)}`,
    ]),
  ),
  ...Object.fromEntries(
    shifted.map((key, i) => [key, `note-${String(i + 1)}`]),
  ),
};

type SizeStats = { solved: number; best: number | null };
type Stats = { [size: string]: SizeStats };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function readStats(saved: unknown): Stats {
  const stats: Stats = {};
  for (const size of sizes) {
    const entry = isRecord(saved) ? saved[String(size)] : undefined;
    const fields = isRecord(entry) ? entry : {};
    stats[String(size)] = {
      solved: isCount(fields.solved) ? fields.solved : 0,
      best: isCount(fields.best) ? fields.best : null,
    };
  }
  return stats;
}

/** 83 456 ms → "1:23". */
function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

const opSymbols: Record<Cage['op'], string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
  '=': '',
};

const opWords: Record<Cage['op'], string> = {
  '+': 'add to',
  '-': 'differ by',
  '*': 'multiply to',
  '/': 'divide to',
  '=': 'is',
};

function build(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'mathdoku';
  root.innerHTML = `
    <div class="mathdoku-bar">
      <div class="mathdoku-sizes" role="group" aria-label="Grid size">
        ${sizes
          .map(
            (size) =>
              `<button type="button" class="mathdoku-button mathdoku-size" data-size="${String(size)}">${String(size)}×${String(size)}</button>`,
          )
          .join('')}
      </div>
      <span class="mathdoku-timer">0:00</span>
    </div>
    <details class="mathdoku-help">
      <summary>How to play</summary>
      <p>Fill the grid so every row and every column holds each number from 1 to the grid size once. The numbers in each outlined cage must make its target with its operation: add (+), multiply (×), subtract (−) or divide (÷), in any order. A cage with one cell gives you its number.</p>
    </details>
    <div class="mathdoku-area">
      <div class="mathdoku-grid" role="grid" aria-label="Puzzle"></div>
    </div>
    <div class="mathdoku-message" hidden>
      <p class="mathdoku-message-text"></p>
      <button type="button" class="mathdoku-button mathdoku-again">New puzzle</button>
    </div>
    <div class="mathdoku-pad">
      <div class="mathdoku-digits"></div>
      <div class="mathdoku-tools">
        <button type="button" class="mathdoku-button mathdoku-notes" aria-pressed="false" title="Notes (N)">✎ Notes</button>
        <button type="button" class="mathdoku-button mathdoku-clear" title="Clear (Backspace)">Clear</button>
        <button type="button" class="mathdoku-button mathdoku-undo" title="Undo (Z)">Undo</button>
        <button type="button" class="mathdoku-button mathdoku-redo" title="Redo (Y)">Redo</button>
        <button type="button" class="mathdoku-button mathdoku-reset" title="Empty the grid">Reset</button>
      </div>
    </div>
    <p class="mathdoku-record"></p>
    <p class="mathdoku-visually-hidden" aria-live="polite"></p>`;
  container.append(root);
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`Mathdoku is missing ${selector}`);
    return element;
  };
  return {
    root,
    sizeButtons: [...root.querySelectorAll<HTMLElement>('.mathdoku-size')],
    timer: find('.mathdoku-timer'),
    area: find('.mathdoku-area'),
    grid: find('.mathdoku-grid'),
    message: find('.mathdoku-message'),
    messageText: find('.mathdoku-message-text'),
    again: find('.mathdoku-again'),
    digits: find('.mathdoku-digits'),
    notes: find('.mathdoku-notes'),
    clear: find('.mathdoku-clear'),
    undo: find('.mathdoku-undo'),
    redo: find('.mathdoku-redo'),
    reset: find('.mathdoku-reset'),
    record: find('.mathdoku-record'),
    announcer: find('[aria-live]'),
  };
}

export function mount(container: HTMLElement, ctx: GameContext): GameInstance {
  const ui = build(container);
  const savedSize = ctx.storage.get(SIZE_KEY);
  let size: Size = isSize(savedSize) ? savedSize : 4;
  let stats = readStats(ctx.storage.get(STATS_KEY));

  let elapsedMs = 0;
  let runningSince: number | undefined;
  let paused = false;

  const savedGame = ctx.storage.get(GAME_KEY);
  const restored = restore(savedGame);
  let state: GameState =
    restored && isSize(restored.puzzle.size) && !isSolved(restored)
      ? restored
      : newGame(generatePuzzle(size, Math.random));
  if (state === restored) {
    size = restored.puzzle.size as Size;
    elapsedMs =
      isRecord(savedGame) && isCount(savedGame.elapsedMs)
        ? savedGame.elapsedMs
        : 0;
  }

  let cursor: Cell = { row: 0, col: 0 };
  let notesMode = false;
  let cells: HTMLElement[] = [];

  const elapsed = () =>
    elapsedMs +
    (runningSince === undefined ? 0 : performance.now() - runningSince);
  const syncClock = () => {
    const run = !isSolved(state) && !paused;
    if (run && runningSince === undefined) runningSince = performance.now();
    if (!run && runningSince !== undefined) {
      elapsedMs = elapsed();
      runningSince = undefined;
    }
    ui.timer.textContent = clock(elapsed());
  };
  const ticker = setInterval(() => {
    if (runningSince !== undefined) ui.timer.textContent = clock(elapsed());
  }, 250);

  const save = () => {
    ctx.storage.set(GAME_KEY, {
      ...serialize(state),
      elapsedMs: Math.round(elapsed()),
    });
  };

  /** Which cage each cell is in, and the cell that shows each cage's label. */
  let cageOf: number[] = [];
  let labelCell = new Set<number>();

  const buildGrid = () => {
    const { puzzle } = state;
    const n = puzzle.size;
    cageOf = Array<number>(n * n).fill(0);
    puzzle.cages.forEach((cage, c) => {
      for (const cell of cage.cells) cageOf[cell] = c;
    });
    labelCell = new Set(puzzle.cages.map((cage) => Math.min(...cage.cells)));
    ui.grid.style.setProperty('--mathdoku-n', String(n));
    ui.grid.innerHTML = Array.from(
      { length: n },
      (_, r) =>
        `<div role="row" class="mathdoku-row">${Array.from(
          { length: n },
          (_, c) => {
            const i = r * n + c;
            const here = cageOf[i];
            const edges = [
              r === 0 || cageOf[i - n] !== here ? 'top' : '',
              c === n - 1 || cageOf[i + 1] !== here ? 'right' : '',
              r === n - 1 || cageOf[i + n] !== here ? 'bottom' : '',
              c === 0 || cageOf[i - 1] !== here ? 'left' : '',
            ]
              .filter(Boolean)
              .join(' ');
            const cage = puzzle.cages[here ?? 0];
            const label =
              cage && labelCell.has(i) && cage.op !== '='
                ? `<span class="mathdoku-label">${String(cage.target)}${opSymbols[cage.op]}</span>`
                : '';
            return `<div role="gridcell" class="mathdoku-cell" data-edges="${edges}">${label}<span class="mathdoku-value"></span><span class="mathdoku-cell-notes"></span></div>`;
          },
        ).join('')}</div>`,
    ).join('');
    cells = [...ui.grid.querySelectorAll<HTMLElement>('.mathdoku-cell')];
    ui.digits.innerHTML = Array.from(
      { length: n },
      (_, i) =>
        `<button type="button" class="mathdoku-button mathdoku-digit" data-digit="${String(i + 1)}">${String(i + 1)}</button>`,
    ).join('');
    layout();
  };

  const cageText = (cage: Cage) =>
    cage.op === '='
      ? `given ${String(cage.target)}`
      : `cage of ${String(cage.cells.length)}, ${opWords[cage.op]} ${String(cage.target)}`;

  const describe = (index: number) => {
    const n = state.puzzle.size;
    const value = state.values[index] ?? 0;
    const cellNotes = state.notes[index] ?? [];
    const cage = state.puzzle.cages[cageOf[index] ?? 0];
    const content =
      value > 0
        ? String(value)
        : cellNotes.length > 0
          ? `notes ${cellNotes.join(' ')}`
          : 'empty';
    return `Row ${String(Math.floor(index / n) + 1)}, column ${String((index % n) + 1)}: ${content}${cage ? `, ${cageText(cage)}` : ''}`;
  };

  const render = () => {
    const n = state.puzzle.size;
    const clash = new Set(conflicts(state));
    const broken = new Set(brokenCages(state));
    const at = cursor.row * n + cursor.col;
    const selectedValue = state.values[at] ?? 0;
    const selectedCage = cageOf[at];
    const solved = isSolved(state);
    cells.forEach((element, i) => {
      const value = state.values[i] ?? 0;
      const row = Math.floor(i / n);
      const col = i % n;
      element.classList.toggle('mathdoku-cursor', i === at && !solved);
      element.classList.toggle(
        'mathdoku-related',
        !solved &&
          (row === cursor.row ||
            col === cursor.col ||
            cageOf[i] === selectedCage),
      );
      element.classList.toggle(
        'mathdoku-same',
        !solved && selectedValue > 0 && value === selectedValue,
      );
      element.classList.toggle('mathdoku-given', state.givens.has(i));
      element.classList.toggle('mathdoku-conflict', clash.has(i));
      element.classList.toggle('mathdoku-broken', broken.has(cageOf[i] ?? -1));
      const valueEl = element.querySelector('.mathdoku-value');
      if (valueEl) valueEl.textContent = value > 0 ? String(value) : '';
      const notesEl = element.querySelector('.mathdoku-cell-notes');
      if (notesEl) {
        notesEl.innerHTML =
          value > 0
            ? ''
            : Array.from({ length: n }, (_, k) =>
                (state.notes[i] ?? []).includes(k + 1)
                  ? `<span>${String(k + 1)}</span>`
                  : '<span></span>',
              ).join('');
      }
      element.setAttribute('aria-label', describe(i));
    });
    ui.root.dataset.solved = String(solved);
    for (const button of ui.sizeButtons) {
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.size) === n),
      );
    }
    ui.notes.setAttribute('aria-pressed', String(notesMode));
    ui.undo.toggleAttribute(
      'disabled',
      state.history.past.length === 0 || solved,
    );
    ui.redo.toggleAttribute(
      'disabled',
      state.history.future.length === 0 || solved,
    );
    const entry = stats[String(n)];
    ui.record.textContent = `${String(n)}×${String(n)}: solved ${String(entry?.solved ?? 0)}${entry?.best == null ? '' : ` · best ${clock(entry.best)}`}`;
    syncClock();
  };

  const layout = () => {
    const n = state.puzzle.size;
    const width = ui.area.clientWidth;
    const height = ui.area.clientHeight;
    if (width === 0 || height === 0) return;
    const cell = Math.floor(Math.min(width / n, height / n, 76));
    ui.grid.style.setProperty('--mathdoku-cell', `${String(cell)}px`);
  };
  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(layout);
  resizeObserver?.observe(ui.area);

  const metCages = (game: GameState) =>
    game.puzzle.cages.filter(
      (cage) =>
        cage.op !== '=' &&
        cageMet(
          cage,
          cage.cells.map((cell) => game.values[cell] ?? 0),
        ),
    ).length;

  const finish = () => {
    syncClock();
    const time = Math.round(elapsed());
    const key = String(state.puzzle.size);
    const entry = stats[key] ?? { solved: 0, best: null };
    const record = entry.best !== null && time < entry.best;
    stats = {
      ...stats,
      [key]: {
        solved: entry.solved + 1,
        best: entry.best === null || record ? time : entry.best,
      },
    };
    ctx.storage.set(STATS_KEY, stats);
    render();
    const text = `Solved in ${clock(time)}!${record ? ' New best time!' : ''}`;
    ui.messageText.textContent = text;
    ui.message.hidden = false;
    ui.announcer.textContent = text;
    ctx.sound.play(solvedSound);
    ui.again.focus({ preventScroll: true });
  };

  /** Moves to `next`, with the right sound, and saves. */
  const apply = (
    next: GameState,
    kind: 'enter' | 'note' | 'clear' | 'undo',
  ) => {
    if (next === state) return;
    const before = state;
    state = next;
    render();
    save();
    if (isSolved(state)) {
      finish();
      return;
    }
    if (kind === 'undo') ctx.sound.play(undoSound);
    else if (kind === 'note') ctx.sound.play(noteSound);
    else if (kind === 'clear') ctx.sound.play(clearSound);
    else if (
      conflicts(state).length > conflicts(before).length ||
      brokenCages(state).length > brokenCages(before).length
    ) {
      ctx.sound.play(conflictSound);
    } else if (metCages(state) > metCages(before)) ctx.sound.play(cageSound);
    else ctx.sound.play(enterSound);
  };

  const startOver = (nextSize: Size = size) => {
    size = nextSize;
    ctx.storage.set(SIZE_KEY, size);
    state = newGame(generatePuzzle(size, Math.random));
    elapsedMs = 0;
    runningSince = undefined;
    cursor = { row: 0, col: 0 };
    ui.message.hidden = true;
    buildGrid();
    render();
    save();
    ui.announcer.textContent = `New ${String(size)} by ${String(size)} puzzle.`;
  };

  const put = (digit: number, asNote: boolean) => {
    if (isSolved(state)) return;
    if (asNote) apply(toggleNote(state, cursor, digit), 'note');
    else if (
      state.values[cursor.row * state.puzzle.size + cursor.col] === digit
    ) {
      apply(clear(state, cursor), 'clear');
    } else apply(enter(state, cursor, digit), 'enter');
  };

  const moveCursor = (dr: number, dc: number) => {
    const n = state.puzzle.size;
    cursor = {
      row: Math.min(Math.max(cursor.row + dr, 0), n - 1),
      col: Math.min(Math.max(cursor.col + dc, 0), n - 1),
    };
    render();
    ui.announcer.textContent = describe(cursor.row * n + cursor.col);
  };

  // Pointer: pick a cell.
  const cellAt = (point: PointerPoint): Cell | undefined => {
    const n = state.puzzle.size;
    const cell = ui.grid.clientWidth / n;
    if (cell <= 0) return undefined;
    const col = Math.floor(point.x / cell);
    const row = Math.floor(point.y / cell);
    if (row < 0 || col < 0 || row >= n || col >= n) return undefined;
    return { row, col };
  };
  ctx.input.onPointer(ui.grid, {
    down(point) {
      ui.root.classList.remove('mathdoku-keyboard');
      const cell = cellAt(point);
      if (!cell) return;
      cursor = cell;
      render();
    },
  });

  ctx.input.onKeys(keyMap, (action, event) => {
    const target = event.target;
    if (
      (event.key === ' ' || event.key === 'Enter') &&
      target instanceof HTMLElement &&
      ui.root.contains(target) &&
      target.closest('button, summary')
    ) {
      (target.closest('button, summary') as HTMLElement).click();
      return;
    }
    ui.root.classList.add('mathdoku-keyboard');
    if (action === 'up') moveCursor(-1, 0);
    else if (action === 'down') moveCursor(1, 0);
    else if (action === 'left') moveCursor(0, -1);
    else if (action === 'right') moveCursor(0, 1);
    else if (action === 'notes') {
      notesMode = !notesMode;
      render();
    } else if (action === 'undo' || action === 'redo') {
      if (!isSolved(state))
        apply(action === 'undo' ? undo(state) : redo(state), 'undo');
    } else if (action === 'clear') {
      if (!isSolved(state)) apply(clear(state, cursor), 'clear');
    } else {
      const [kind, digit] = action.split('-');
      put(Number(digit), kind === 'note' || notesMode);
    }
  });

  // Buttons.
  const onDigit = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-digit]',
    );
    if (button) put(Number(button.dataset.digit), notesMode);
  };
  const onSize = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-size]',
    );
    const chosen = Number(button?.dataset.size);
    if (isSize(chosen)) startOver(chosen);
  };
  const onNotes = () => {
    notesMode = !notesMode;
    render();
  };
  const onClear = () => {
    if (!isSolved(state)) apply(clear(state, cursor), 'clear');
  };
  const onUndo = () => {
    if (!isSolved(state)) apply(undo(state), 'undo');
  };
  const onRedo = () => {
    if (!isSolved(state)) apply(redo(state), 'undo');
  };
  const onReset = () => {
    if (!isSolved(state)) apply(resetPuzzle(state), 'clear');
  };
  const onAgain = () => {
    startOver();
  };
  ui.digits.addEventListener('click', onDigit);
  for (const button of ui.sizeButtons) button.addEventListener('click', onSize);
  ui.notes.addEventListener('click', onNotes);
  ui.clear.addEventListener('click', onClear);
  ui.undo.addEventListener('click', onUndo);
  ui.redo.addEventListener('click', onRedo);
  ui.reset.addEventListener('click', onReset);
  ui.again.addEventListener('click', onAgain);

  buildGrid();
  render();
  save();

  return {
    unmount() {
      clearInterval(ticker);
      syncClock();
      save();
      resizeObserver?.disconnect();
      ui.digits.removeEventListener('click', onDigit);
      for (const button of ui.sizeButtons)
        button.removeEventListener('click', onSize);
      ui.notes.removeEventListener('click', onNotes);
      ui.clear.removeEventListener('click', onClear);
      ui.undo.removeEventListener('click', onUndo);
      ui.redo.removeEventListener('click', onRedo);
      ui.reset.removeEventListener('click', onReset);
      ui.again.removeEventListener('click', onAgain);
      ui.root.remove();
    },
    restart: () => {
      startOver();
    },
    pause() {
      paused = true;
      syncClock();
      save();
    },
    resume() {
      paused = false;
      syncClock();
    },
  };
}
