import type { GameContext, GameInstance, PointerPoint } from '../../platform';
import {
  chord,
  minesLeft,
  newGame,
  open,
  restore,
  serialize,
  status,
  toggleFlag,
  view,
  type Cell,
  type CellView,
  type Difficulty,
  type GameState,
} from './rules';
import {
  boomSound,
  chordSound,
  flagSound,
  openSound,
  unflagSound,
  winSound,
} from './sounds';
import './minesweeper.css';

const GAME_KEY = 'game';
const LEVEL_KEY = 'level';
const NO_GUESS_KEY = 'noGuess';
const STATS_KEY = 'stats';

/** Hold a press this long to flag. */
const LONG_PRESS_MS = 400;

const levels: readonly Difficulty[] = ['beginner', 'intermediate', 'expert'];
const levelNames: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  expert: 'Expert',
};

type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'open'
  | 'flag'
  | 'beginner'
  | 'intermediate'
  | 'expert'
  | 'no-guess';

const keyMap: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  ' ': 'open',
  Enter: 'open',
  f: 'flag',
  '1': 'beginner',
  '2': 'intermediate',
  '3': 'expert',
  g: 'no-guess',
};

type LevelStats = {
  played: number;
  won: number;
  /** Fastest win in milliseconds, if any. */
  best: number | null;
};

type Stats = { [level in Difficulty]: LevelStats };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isLevel = (value: unknown): value is Difficulty =>
  levels.includes(value as Difficulty);

function readStats(saved: unknown): Stats {
  const stats = {} as Stats;
  for (const level of levels) {
    const entry = isRecord(saved) ? saved[level] : undefined;
    const fields = isRecord(entry) ? entry : {};
    stats[level] = {
      played: isCount(fields.played) ? fields.played : 0,
      won: isCount(fields.won) ? fields.won : 0,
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

const flagSvg = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3v14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 3.5 16 7.5 7 11.5Z" fill="#e0453a"/></svg>`;
const mineSvg = `<svg viewBox="0 0 20 20" aria-hidden="true"><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 2.5v15M2.5 10h15M4.7 4.7l10.6 10.6M15.3 4.7 4.7 15.3"/></g><circle cx="10" cy="10" r="5" fill="currentColor"/><circle cx="8.3" cy="8.3" r="1.4" fill="#fff"/></svg>`;

/** How each kind of hidden or revealed cell reads and looks. */
const looks: Record<
  Exclude<CellView, number>,
  { label: string; icon: string }
> = {
  hidden: { label: 'hidden', icon: '' },
  flagged: { label: 'flagged', icon: flagSvg },
  mine: { label: 'mine', icon: mineSvg },
  exploded: { label: 'exploded mine', icon: mineSvg },
  'wrong-flag': { label: 'wrong flag', icon: flagSvg },
};

/** What a cell shows: its label for screen readers, and its content. */
function cellLook(cell: CellView): { label: string; icon: string } {
  if (typeof cell !== 'number') return looks[cell];
  if (cell === 0) return { label: 'open', icon: '' };
  const label = `${String(cell)} ${cell === 1 ? 'mine' : 'mines'} near`;
  return { label, icon: String(cell) };
}

const describeCell = ({ row, col }: Cell, cell: CellView) =>
  `Row ${String(row + 1)}, column ${String(col + 1)}: ${cellLook(cell).label}`;

/** The middle of a board, where the cursor starts. */
const middleOf = (game: GameState): Cell => ({
  row: Math.floor(game.rows / 2),
  col: Math.floor(game.cols / 2),
});

function build(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'minesweeper';
  root.innerHTML = `
    <div class="minesweeper-levels" role="group" aria-label="Difficulty">
      ${levels
        .map(
          (level, i) =>
            `<button type="button" class="minesweeper-button minesweeper-level" data-level="${level}" title="${levelNames[level]} (${String(i + 1)})">${levelNames[level]}</button>`,
        )
        .join('')}
    </div>
    <div class="minesweeper-bar">
      <span class="minesweeper-stat" title="Mines left">${mineSvg}<span class="minesweeper-mines"></span></span>
      <span class="minesweeper-stat minesweeper-timer" title="Time">0:00</span>
      <button type="button" class="minesweeper-button minesweeper-mode" aria-pressed="false" title="Taps place flags">${flagSvg}<span>Flag mode</span></button>
      <button type="button" class="minesweeper-button minesweeper-no-guess" aria-pressed="false" title="Only deal boards you can clear by logic (G)">No guessing</button>
    </div>
    <div class="minesweeper-area">
      <div class="minesweeper-board" role="grid" aria-label="Minefield"></div>
      <div class="minesweeper-message" hidden>
        <p class="minesweeper-message-text"></p>
        <button type="button" class="minesweeper-button minesweeper-again">Play again</button>
      </div>
    </div>
    <p class="minesweeper-record"></p>
    <p class="minesweeper-visually-hidden" aria-live="polite"></p>`;
  container.append(root);
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`Minesweeper is missing ${selector}`);
    return element;
  };
  return {
    root,
    levelButtons: [...root.querySelectorAll<HTMLElement>('.minesweeper-level')],
    mines: find('.minesweeper-mines'),
    timer: find('.minesweeper-timer'),
    mode: find('.minesweeper-mode'),
    noGuess: find('.minesweeper-no-guess'),
    area: find('.minesweeper-area'),
    board: find('.minesweeper-board'),
    message: find('.minesweeper-message'),
    messageText: find('.minesweeper-message-text'),
    again: find('.minesweeper-again'),
    record: find('.minesweeper-record'),
    announcer: find('[aria-live]'),
  };
}

export function mount(container: HTMLElement, ctx: GameContext): GameInstance {
  const ui = build(container);
  const savedLevel = ctx.storage.get(LEVEL_KEY);
  let level: Difficulty = isLevel(savedLevel) ? savedLevel : 'beginner';
  let noGuess = ctx.storage.get(NO_GUESS_KEY) === true;
  let stats = readStats(ctx.storage.get(STATS_KEY));

  /** Play time before the current stretch, and when that stretch started. */
  let elapsedMs = 0;
  let runningSince: number | undefined;
  let paused = false;

  const savedGame = ctx.storage.get(GAME_KEY);
  let state: GameState = newGame(level, { noGuess });
  if (isRecord(savedGame) && savedGame.level === level) {
    const restored = restore(savedGame);
    const savedStatus = restored && status(restored);
    if (restored && (savedStatus === 'playing' || savedStatus === 'ready')) {
      state = restored;
      elapsedMs = isCount(savedGame.elapsedMs) ? savedGame.elapsedMs : 0;
    }
  }

  let cursor: Cell = middleOf(state);
  let flagMode = false;
  /** Show the expert board turned on its side when that fits a tall screen better. */
  let transposed = false;
  let cells: HTMLElement[] = [];

  const elapsed = () =>
    elapsedMs +
    (runningSince === undefined ? 0 : performance.now() - runningSince);

  const syncClock = () => {
    const shouldRun = status(state) === 'playing' && !paused;
    if (shouldRun && runningSince === undefined)
      runningSince = performance.now();
    if (!shouldRun && runningSince !== undefined) {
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
      level,
      elapsedMs: Math.round(elapsed()),
    });
  };

  // Display rows and columns, which swap when the board is turned.
  const displayRows = () => (transposed ? state.cols : state.rows);
  const displayCols = () => (transposed ? state.rows : state.cols);
  const toCell = (r: number, c: number): Cell =>
    transposed ? { row: c, col: r } : { row: r, col: c };
  const toDisplay = ({ row, col }: Cell) =>
    transposed ? { r: col, c: row } : { r: row, c: col };

  const buildBoard = () => {
    ui.board.replaceChildren();
    ui.board.style.setProperty('--minesweeper-cols', String(displayCols()));
    ui.board.style.setProperty('--minesweeper-rows', String(displayRows()));
    cells = [];
    for (let r = 0; r < displayRows(); r++) {
      const row = document.createElement('div');
      row.setAttribute('role', 'row');
      row.className = 'minesweeper-row';
      for (let c = 0; c < displayCols(); c++) {
        const cell = document.createElement('div');
        cell.setAttribute('role', 'gridcell');
        cell.className = 'minesweeper-cell';
        row.append(cell);
        cells.push(cell);
      }
      ui.board.append(row);
    }
  };

  const render = () => {
    const board = view(state);
    const at = toDisplay(cursor);
    cells.forEach((element, i) => {
      const r = Math.floor(i / displayCols());
      const c = i % displayCols();
      const { row, col } = toCell(r, c);
      const cell = board[row]?.[col] ?? 'hidden';
      const kind = typeof cell === 'number' ? 'open' : cell;
      element.dataset.state = kind;
      element.dataset.count = typeof cell === 'number' ? String(cell) : '';
      element.classList.toggle('minesweeper-cursor', r === at.r && c === at.c);
      element.setAttribute('aria-label', describeCell({ row, col }, cell));
      element.innerHTML = cellLook(cell).icon;
    });
    ui.mines.textContent = String(minesLeft(state));
    ui.root.dataset.status = status(state);
    for (const button of ui.levelButtons) {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.level === level),
      );
    }
    ui.mode.setAttribute('aria-pressed', String(flagMode));
    ui.noGuess.setAttribute('aria-pressed', String(noGuess));
    const best = stats[level].best;
    ui.record.textContent = `${levelNames[level]}: won ${String(stats[level].won)} of ${String(stats[level].played)}${best === null ? '' : ` · best ${clock(best)}`}`;
    syncClock();
  };

  /** Fits the cells to the space, turning the board if that makes them bigger. */
  const layout = () => {
    const width = ui.area.clientWidth;
    const height = ui.area.clientHeight;
    if (width === 0 || height === 0) return;
    const fit = (cols: number, rows: number) =>
      Math.min(width / cols, height / rows);
    const turn =
      state.cols !== state.rows &&
      fit(state.rows, state.cols) > fit(state.cols, state.rows) * 1.15;
    if (turn !== transposed) {
      transposed = turn;
      buildBoard();
      render();
    }
    const size = Math.floor(Math.min(fit(displayCols(), displayRows()), 44));
    ui.board.style.setProperty('--minesweeper-cell', `${String(size)}px`);
  };
  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(layout);
  resizeObserver?.observe(ui.area);

  /** Counts a game as played once its first cell opens. */
  const countStart = (before: GameState) => {
    if (status(before) !== 'ready' || status(state) === 'ready') return;
    const entry = stats[level];
    stats = { ...stats, [level]: { ...entry, played: entry.played + 1 } };
    ctx.storage.set(STATS_KEY, stats);
  };

  const finish = (before: GameState) => {
    const now = status(state);
    if (now === status(before) || (now !== 'won' && now !== 'lost')) return;
    syncClock();
    const time = Math.round(elapsed());
    const entry = stats[level];
    const record = now === 'won' && (entry.best === null || time < entry.best);
    stats = {
      ...stats,
      [level]: {
        played: entry.played,
        won: entry.won + (now === 'won' ? 1 : 0),
        best: record ? time : entry.best,
      },
    };
    ctx.storage.set(STATS_KEY, stats);
    const text =
      now === 'won'
        ? `Cleared in ${clock(time)}!${record ? ' New best time!' : ''}`
        : 'Boom! You hit a mine.';
    ui.messageText.textContent = text;
    ui.message.hidden = false;
    ui.message.dataset.kind = now;
    ui.announcer.textContent = text;
    ctx.sound.play(now === 'won' ? winSound : boomSound);
  };

  const openedCount = (game: GameState) => game.opened.filter(Boolean).length;

  const apply = (next: GameState, chorded = false) => {
    if (next === state) return;
    const before = state;
    state = next;
    countStart(before);
    if (chorded) ctx.sound.play(chordSound);
    if (status(state) !== 'lost') {
      const flagsBefore = before.flagged.filter(Boolean).length;
      const flagsNow = state.flagged.filter(Boolean).length;
      const opened = openedCount(state) - openedCount(before);
      if (opened > 0) ctx.sound.play(openSound(opened));
      else if (flagsNow > flagsBefore) ctx.sound.play(flagSound);
      else if (flagsNow < flagsBefore) ctx.sound.play(unflagSound);
    }
    finish(before);
    render();
    save();
  };

  const startOver = (nextLevel = level) => {
    level = nextLevel;
    ctx.storage.set(LEVEL_KEY, level);
    state = newGame(level, { noGuess });
    elapsedMs = 0;
    runningSince = undefined;
    cursor = middleOf(state);
    ui.message.hidden = true;
    ui.announcer.textContent = `New ${levelNames[level]} game.`;
    transposed = false;
    buildBoard();
    layout();
    render();
    save();
  };

  const isOpened = (cell: Cell) =>
    typeof view(state)[cell.row]?.[cell.col] === 'number';

  /**
   * Acts on a cell: an opened number chords; a hidden cell opens, or takes
   * or loses a flag when `flagging`.
   */
  const act = (cell: Cell, flagging: boolean) => {
    cursor = cell;
    if (isOpened(cell)) apply(chord(state, cell), true);
    else if (flagging) apply(toggleFlag(state, cell));
    else apply(open(state, cell));
    render();
  };

  const toggleNoGuess = () => {
    noGuess = !noGuess;
    ctx.storage.set(NO_GUESS_KEY, noGuess);
    // A board with no mines yet can switch at once; otherwise the next one does.
    if (status(state) === 'ready') startOver();
    else render();
  };

  // Pointer: tap or left-click opens, hold or right-click flags, middle-click chords.
  const cellAt = (point: PointerPoint): Cell | undefined => {
    const size = ui.board.clientWidth / displayCols();
    if (size <= 0) return undefined;
    const c = Math.floor(point.x / size);
    const r = Math.floor(point.y / size);
    if (r < 0 || c < 0 || r >= displayRows() || c >= displayCols())
      return undefined;
    return toCell(r, c);
  };
  const same = (a: Cell | undefined, b: Cell | undefined) =>
    a !== undefined && b !== undefined && a.row === b.row && a.col === b.col;
  let pressed: { cell: Cell; held: boolean } | undefined;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  const cancelHold = () => {
    clearTimeout(holdTimer);
    holdTimer = undefined;
  };

  ctx.input.onPointer(
    ui.board,
    {
      down(point) {
        ui.root.classList.remove('minesweeper-keyboard');
        const cell = cellAt(point);
        cancelHold();
        if (!cell || !ui.message.hidden) {
          pressed = undefined;
          return;
        }
        pressed = { cell, held: false };
        if (point.button === 'primary') {
          holdTimer = setTimeout(() => {
            if (!pressed) return;
            pressed.held = true;
            act(pressed.cell, true);
          }, LONG_PRESS_MS);
        }
      },
      move(point) {
        if (pressed && !same(cellAt(point), pressed.cell)) {
          cancelHold();
          pressed = undefined;
        }
      },
      up(point) {
        cancelHold();
        const start = pressed;
        pressed = undefined;
        if (!start || start.held || !same(cellAt(point), start.cell)) return;
        if (point.button === 'middle') apply(chord(state, start.cell), true);
        else act(start.cell, flagMode || point.button === 'secondary');
      },
    },
    { blockContextMenu: true },
  );

  const moveCursor = (dr: number, dc: number) => {
    const at = toDisplay(cursor);
    const r = Math.min(Math.max(at.r + dr, 0), displayRows() - 1);
    const c = Math.min(Math.max(at.c + dc, 0), displayCols() - 1);
    cursor = toCell(r, c);
    render();
    const cell = view(state)[cursor.row]?.[cursor.col] ?? 'hidden';
    ui.announcer.textContent = describeCell(cursor, cell);
  };

  ctx.input.onKeys(keyMap, (action) => {
    ui.root.classList.add('minesweeper-keyboard');
    if (action === 'up') moveCursor(-1, 0);
    else if (action === 'down') moveCursor(1, 0);
    else if (action === 'left') moveCursor(0, -1);
    else if (action === 'right') moveCursor(0, 1);
    else if (action === 'no-guess') toggleNoGuess();
    else if (isLevel(action)) startOver(action);
    else if (!ui.message.hidden) startOver();
    else act(cursor, action === 'flag');
  });

  const onLevel = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-level]',
    );
    if (button && isLevel(button.dataset.level))
      startOver(button.dataset.level);
  };
  const onMode = () => {
    flagMode = !flagMode;
    render();
  };
  const onAgain = () => {
    startOver();
  };
  for (const button of ui.levelButtons)
    button.addEventListener('click', onLevel);
  ui.mode.addEventListener('click', onMode);
  ui.noGuess.addEventListener('click', toggleNoGuess);
  ui.again.addEventListener('click', onAgain);

  buildBoard();
  layout();
  render();

  return {
    unmount() {
      clearInterval(ticker);
      cancelHold();
      resizeObserver?.disconnect();
      for (const button of ui.levelButtons)
        button.removeEventListener('click', onLevel);
      ui.mode.removeEventListener('click', onMode);
      ui.noGuess.removeEventListener('click', toggleNoGuess);
      ui.again.removeEventListener('click', onAgain);
      save();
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
