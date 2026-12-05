import type { GameContext, GameInstance, PointerPoint } from '../../platform';
import { puzzles } from './puzzles';
import {
  isSolved,
  lineStatus,
  newPuzzle,
  paintLine,
  redo,
  restore,
  serialize,
  setCell,
  undo,
  type Cell,
  type GameState,
  type Mark,
  type Puzzle,
} from './rules';
import {
  clearSound,
  crossSound,
  fillSound,
  lineSound,
  solvedSound,
  undoSound,
} from './sounds';
import './nonogram.css';

const PROGRESS_KEY = 'progress';
const SOLVED_KEY = 'solved';
const BEST_KEY = 'best';
const MODE_KEY = 'mode';
const CURRENT_KEY = 'current';

type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'fill'
  | 'cross'
  | 'clear'
  | 'undo'
  | 'redo';

const keyMap: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  ' ': 'fill',
  Enter: 'fill',
  x: 'cross',
  Backspace: 'clear',
  Delete: 'clear',
  z: 'undo',
  y: 'redo',
};

type Progress = Record<string, { marks: string[]; elapsedMs: number }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function readProgress(saved: unknown): Progress {
  const progress: Progress = {};
  if (!isRecord(saved)) return progress;
  for (const puzzle of puzzles) {
    const entry = saved[puzzle.id];
    if (!isRecord(entry) || !restore(entry, puzzle)) continue;
    progress[puzzle.id] = {
      marks: entry.marks as string[],
      elapsedMs: isCount(entry.elapsedMs) ? entry.elapsedMs : 0,
    };
  }
  return progress;
}

/** `progress` without the puzzle `id`. */
const without = (progress: Progress, id: string): Progress =>
  Object.fromEntries(Object.entries(progress).filter(([key]) => key !== id));

function readBest(saved: unknown): Record<string, number> {
  const best: Record<string, number> = {};
  if (!isRecord(saved)) return best;
  for (const [id, time] of Object.entries(saved))
    if (isCount(time)) best[id] = time;
  return best;
}

/** 83 456 ms → "1:23". */
function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

const sizeOf = (puzzle: Puzzle) => puzzle.picture.length;

/** A small picture of a puzzle, for the list. */
function thumbnail(puzzle: Puzzle): string {
  const n = sizeOf(puzzle);
  const rects = puzzle.picture
    .flatMap((row, r) =>
      row
        .split('')
        .map((c, col) =>
          c === '#'
            ? `<rect x="${String(col)}" y="${String(r)}" width="1.02" height="1.02"/>`
            : '',
        ),
    )
    .join('');
  return `<svg viewBox="0 0 ${String(n)} ${String(n)}" aria-hidden="true">${rects}</svg>`;
}

const crossSvg = `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

function build(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'nonogram';
  root.innerHTML = `
    <section class="nonogram-list" aria-label="Puzzles">
      <details class="nonogram-help">
        <summary>How to play</summary>
        <p>The numbers beside each row and above each column are the lengths of its runs of filled cells, in order, with at least one empty cell between runs. Fill the cells that must be filled and cross out the ones that must be empty, until the picture appears. Every puzzle can be solved by logic, without guessing.</p>
      </details>
      <div class="nonogram-groups"></div>
    </section>
    <section class="nonogram-play" hidden>
      <div class="nonogram-bar">
        <button type="button" class="nonogram-button nonogram-back">‹ Puzzles</button>
        <span class="nonogram-title"></span>
        <span class="nonogram-timer">0:00</span>
      </div>
      <div class="nonogram-bar">
        <div class="nonogram-modes" role="group" aria-label="Tap to">
          <button type="button" class="nonogram-button nonogram-mode" data-mode="filled"><span class="nonogram-swatch"></span>Fill</button>
          <button type="button" class="nonogram-button nonogram-mode" data-mode="crossed">${crossSvg}Cross</button>
        </div>
        <button type="button" class="nonogram-button nonogram-undo" title="Undo (Z)">Undo</button>
        <button type="button" class="nonogram-button nonogram-redo" title="Redo (Y)">Redo</button>
      </div>
      <div class="nonogram-area">
        <div class="nonogram-board">
          <div class="nonogram-corner"></div>
          <div class="nonogram-col-clues"></div>
          <div class="nonogram-row-clues"></div>
          <div class="nonogram-cells" role="grid"></div>
        </div>
      </div>
      <div class="nonogram-message" hidden>
        <p class="nonogram-message-text"></p>
        <button type="button" class="nonogram-button nonogram-next">Next puzzle</button>
      </div>
    </section>
    <p class="nonogram-visually-hidden" aria-live="polite"></p>`;
  container.append(root);
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`Nonogram is missing ${selector}`);
    return element;
  };
  return {
    root,
    list: find('.nonogram-list'),
    groups: find('.nonogram-groups'),
    play: find('.nonogram-play'),
    back: find('.nonogram-back'),
    title: find('.nonogram-title'),
    timer: find('.nonogram-timer'),
    modes: [...root.querySelectorAll<HTMLElement>('.nonogram-mode')],
    undo: find('.nonogram-undo'),
    redo: find('.nonogram-redo'),
    area: find('.nonogram-area'),
    board: find('.nonogram-board'),
    colClues: find('.nonogram-col-clues'),
    rowClues: find('.nonogram-row-clues'),
    cells: find('.nonogram-cells'),
    message: find('.nonogram-message'),
    messageText: find('.nonogram-message-text'),
    next: find('.nonogram-next'),
    announcer: find('[aria-live]'),
  };
}

export function mount(container: HTMLElement, ctx: GameContext): GameInstance {
  const ui = build(container);
  let progress = readProgress(ctx.storage.get(PROGRESS_KEY));
  const savedSolved = ctx.storage.get(SOLVED_KEY);
  const solved = new Set<string>(
    Array.isArray(savedSolved)
      ? savedSolved.filter((id): id is string =>
          puzzles.some((p) => p.id === id),
        )
      : [],
  );
  let best = readBest(ctx.storage.get(BEST_KEY));
  let mode: Mark =
    ctx.storage.get(MODE_KEY) === 'crossed' ? 'crossed' : 'filled';

  let state: GameState | undefined;
  let cursor: Cell = { row: 0, col: 0 };
  let elapsedMs = 0;
  let runningSince: number | undefined;
  let paused = false;
  let cellElements: HTMLElement[] = [];
  let rowClueElements: HTMLElement[] = [];
  let colClueElements: HTMLElement[] = [];

  const elapsed = () =>
    elapsedMs +
    (runningSince === undefined ? 0 : performance.now() - runningSince);
  const syncClock = () => {
    const run = state !== undefined && !isSolved(state) && !paused;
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

  const saveProgress = () => {
    if (!state) return;
    const id = state.puzzle.id;
    if (isSolved(state)) {
      progress = without(progress, id);
    } else {
      progress = {
        ...progress,
        [id]: {
          marks: [...serialize(state).marks],
          elapsedMs: Math.round(elapsed()),
        },
      };
    }
    ctx.storage.set(PROGRESS_KEY, progress);
  };

  // ── The puzzle list ──────────────────────────────────────────────────────

  const renderList = () => {
    const sizes = [5, 10, 15];
    ui.groups.innerHTML = sizes
      .map((size) => {
        const group = puzzles.filter((p) => sizeOf(p) === size);
        const done = group.filter((p) => solved.has(p.id)).length;
        const tiles = group
          .map((puzzle) => {
            const number = puzzles.indexOf(puzzle) + 1;
            const isDone = solved.has(puzzle.id);
            const started = !isDone && puzzle.id in progress;
            const label = isDone
              ? `${puzzle.name}, solved${best[puzzle.id] === undefined ? '' : `, best ${clock(best[puzzle.id] ?? 0)}`}`
              : `Puzzle ${String(number)}, ${String(size)} by ${String(size)}${started ? ', in progress' : ''}`;
            return `<button type="button" class="nonogram-tile" data-id="${puzzle.id}" data-state="${isDone ? 'solved' : started ? 'started' : 'new'}" aria-label="${label}">
              <span class="nonogram-thumb">${isDone ? thumbnail(puzzle) : '?'}</span>
              <span class="nonogram-tile-name">${isDone ? puzzle.name : `#${String(number)}`}</span>
            </button>`;
          })
          .join('');
        return `<h2 class="nonogram-group-title">${String(size)} × ${String(size)} <span>${String(done)}/${String(group.length)}</span></h2><div class="nonogram-tiles">${tiles}</div>`;
      })
      .join('');
  };

  const showList = () => {
    if (state) {
      syncClock();
      saveProgress();
    }
    state = undefined;
    runningSince = undefined;
    ctx.storage.remove(CURRENT_KEY);
    renderList();
    ui.play.hidden = true;
    ui.list.hidden = false;
  };

  // ── The board ────────────────────────────────────────────────────────────

  const n = () => state?.clues.rows.length ?? 0;

  const buildBoard = (game: GameState) => {
    const size = game.clues.rows.length;
    ui.board.style.setProperty('--nonogram-n', String(size));
    const longestRow = Math.max(1, ...game.clues.rows.map((c) => c.length));
    const longestCol = Math.max(1, ...game.clues.cols.map((c) => c.length));
    ui.board.style.setProperty('--nonogram-row-clue', String(longestRow));
    ui.board.style.setProperty('--nonogram-col-clue', String(longestCol));
    const clueHtml = (clue: readonly number[]) =>
      (clue.length === 0 ? [0] : clue)
        .map((v) => `<span>${String(v)}</span>`)
        .join('');
    ui.colClues.innerHTML = game.clues.cols
      .map(
        (clue, c) =>
          `<div class="nonogram-clue" aria-label="Column ${String(c + 1)}: ${clue.join(' ') || '0'}">${clueHtml(clue)}</div>`,
      )
      .join('');
    ui.rowClues.innerHTML = game.clues.rows
      .map(
        (clue, r) =>
          `<div class="nonogram-clue" aria-label="Row ${String(r + 1)}: ${clue.join(' ') || '0'}">${clueHtml(clue)}</div>`,
      )
      .join('');
    ui.cells.innerHTML = Array.from(
      { length: size },
      (_, r) =>
        `<div role="row" class="nonogram-row">${Array.from(
          { length: size },
          (_, c) =>
            `<div role="gridcell" class="nonogram-cell${c % 5 === 4 && c < size - 1 ? ' nonogram-edge-right' : ''}${r % 5 === 4 && r < size - 1 ? ' nonogram-edge-bottom' : ''}"></div>`,
        ).join('')}</div>`,
    ).join('');
    cellElements = [
      ...ui.cells.querySelectorAll<HTMLElement>('.nonogram-cell'),
    ];
    rowClueElements = [...ui.rowClues.children] as HTMLElement[];
    colClueElements = [...ui.colClues.children] as HTMLElement[];
    layout();
  };

  const render = () => {
    if (!state) return;
    const game = state;
    const size = n();
    const done = isSolved(game);
    ui.play.dataset.solved = String(done);
    cellElements.forEach((element, i) => {
      const r = Math.floor(i / size);
      const c = i % size;
      const mark = game.marks[r]?.[c] ?? 'blank';
      element.dataset.mark = mark;
      element.innerHTML = mark === 'crossed' && !done ? crossSvg : '';
      element.classList.toggle(
        'nonogram-cursor',
        r === cursor.row && c === cursor.col,
      );
      element.classList.toggle(
        'nonogram-focus-line',
        r === cursor.row || c === cursor.col,
      );
      element.setAttribute(
        'aria-label',
        `Row ${String(r + 1)}, column ${String(c + 1)}: ${mark === 'blank' ? 'blank' : mark}`,
      );
    });
    rowClueElements.forEach((element, r) => {
      element.dataset.status = lineStatus(game, 'row', r);
      element.classList.toggle('nonogram-focus-line', r === cursor.row);
    });
    colClueElements.forEach((element, c) => {
      element.dataset.status = lineStatus(game, 'col', c);
      element.classList.toggle('nonogram-focus-line', c === cursor.col);
    });
    for (const button of ui.modes) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
    ui.undo.toggleAttribute('disabled', game.history.past.length === 0 || done);
    ui.redo.toggleAttribute(
      'disabled',
      game.history.future.length === 0 || done,
    );
    syncClock();
  };

  /** Sizes cells to fit the clues and grid in the space. */
  const layout = () => {
    const size = n();
    const width = ui.area.clientWidth;
    const height = ui.area.clientHeight;
    if (size === 0 || width === 0 || height === 0) return;
    const rowClue =
      Number(ui.board.style.getPropertyValue('--nonogram-row-clue')) || 1;
    const colClue =
      Number(ui.board.style.getPropertyValue('--nonogram-col-clue')) || 1;
    // Each clue number takes about 0.55 (across) or 0.6 (down) of a cell.
    const cell = Math.min(
      width / (size + rowClue * 0.55 + 0.4),
      height / (size + colClue * 0.62 + 0.4),
      44,
    );
    ui.board.style.setProperty(
      '--nonogram-cell',
      `${String(Math.floor(cell))}px`,
    );
  };
  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(layout);
  resizeObserver?.observe(ui.area);

  const doneLines = (game: GameState) =>
    game.clues.rows.filter((_, r) => lineStatus(game, 'row', r) === 'done')
      .length +
    game.clues.cols.filter((_, c) => lineStatus(game, 'col', c) === 'done')
      .length;

  const countMarks = (game: GameState, mark: Mark) =>
    game.marks.flat().filter((m) => m === mark).length;

  /** The sound for a change of marks, if any. */
  const markSound = (before: GameState, after: GameState) => {
    if (countMarks(after, 'filled') > countMarks(before, 'filled'))
      return fillSound;
    if (countMarks(after, 'crossed') > countMarks(before, 'crossed'))
      return crossSound;
    return clearSound;
  };

  const celebrate = () => {
    if (!state) return;
    const id = state.puzzle.id;
    syncClock();
    const time = Math.round(elapsed());
    const previous = best[id];
    const record = previous !== undefined && time < previous;
    if (previous === undefined || record) best = { ...best, [id]: time };
    solved.add(id);
    ctx.storage.set(BEST_KEY, best);
    ctx.storage.set(SOLVED_KEY, [...solved]);
    const text = `${state.puzzle.name}! Solved in ${clock(time)}.${record ? ' New best time!' : ''}`;
    ui.messageText.textContent = text;
    ui.message.hidden = false;
    ui.next.hidden = nextPuzzle() === undefined;
    ui.announcer.textContent = text;
    ctx.sound.play(solvedSound);
    (ui.next.hidden ? ui.back : ui.next).focus({ preventScroll: true });
  };

  /** Moves to `next`, with sounds, and saves; `quiet` skips the mark sound. */
  const apply = (next: GameState, quiet = false) => {
    if (!state || next === state) return;
    const before = state;
    const wasSolved = isSolved(before);
    state = next;
    render();
    saveProgress();
    if (isSolved(state) && !wasSolved) {
      celebrate();
      return;
    }
    if (!quiet) ctx.sound.play(markSound(before, state));
    if (doneLines(state) > doneLines(before)) ctx.sound.play(lineSound);
  };

  const openPuzzle = (puzzle: Puzzle) => {
    const saved = progress[puzzle.id];
    state = (saved && restore(saved, puzzle)) ?? newPuzzle(puzzle);
    elapsedMs = saved?.elapsedMs ?? 0;
    runningSince = undefined;
    cursor = { row: 0, col: 0 };
    ctx.storage.set(CURRENT_KEY, puzzle.id);
    const number = puzzles.indexOf(puzzle) + 1;
    ui.title.textContent = `#${String(number)} · ${String(sizeOf(puzzle))}×${String(sizeOf(puzzle))}`;
    ui.message.hidden = true;
    ui.list.hidden = true;
    ui.play.hidden = false;
    buildBoard(state);
    render();
    ui.announcer.textContent = `Puzzle ${String(number)}, ${String(sizeOf(puzzle))} by ${String(sizeOf(puzzle))}.`;
  };

  const nextPuzzle = (): Puzzle | undefined => {
    if (!state) return undefined;
    const from = puzzles.indexOf(state.puzzle);
    return [...puzzles.slice(from + 1), ...puzzles.slice(0, from)].find(
      (p) => !solved.has(p.id),
    );
  };

  const reset = () => {
    if (!state) return;
    const puzzle = state.puzzle;
    progress = without(progress, puzzle.id);
    ctx.storage.set(PROGRESS_KEY, progress);
    openPuzzle(puzzle);
  };

  // ── Painting, by pointer or by held key ──────────────────────────────────

  /** A drag (or held key) in progress: marks before it, where it started, what it paints. */
  let stroke: { base: GameState; from: Cell; mark: Mark } | undefined;

  /** The mark a stroke starting on `cell` paints: `want`, or blank if it's already there. */
  const strokeMark = (cell: Cell, want: Mark): Mark =>
    state?.marks[cell.row]?.[cell.col] === want ? 'blank' : want;

  const startStroke = (cell: Cell, want: Mark) => {
    if (!state || isSolved(state)) return;
    const mark = strokeMark(cell, want);
    stroke = { base: state, from: cell, mark };
    cursor = cell;
    apply(paintLine(state, cell, cell, mark));
    render();
  };

  const extendStroke = (to: Cell) => {
    if (!stroke || !state || isSolved(state)) return;
    // Painting from the marks before the stroke keeps it one undo step.
    const next = paintLine(stroke.base, stroke.from, to, stroke.mark);
    const changed = next.marks.some((row, r) =>
      row.some((m, c) => m !== state?.marks[r]?.[c]),
    );
    if (changed) apply(next);
  };

  const endStroke = () => {
    stroke = undefined;
  };

  const cellAt = (point: PointerPoint): Cell | undefined => {
    const size = n();
    const cell = ui.cells.clientWidth / size;
    if (size === 0 || cell <= 0) return undefined;
    const col = Math.floor(point.x / cell);
    const row = Math.floor(point.y / cell);
    if (row < 0 || col < 0 || row >= size || col >= size) return undefined;
    return { row, col };
  };

  ctx.input.onPointer(ui.cells, {
    down(point) {
      ui.root.classList.remove('nonogram-keyboard');
      const cell = cellAt(point);
      if (!cell) return;
      const want: Mark = point.button === 'secondary' ? 'crossed' : mode;
      startStroke(cell, want);
    },
    move(point) {
      if (!stroke) return;
      const cell = cellAt(point);
      if (!cell) return;
      extendStroke(cell);
      cursor = cell;
      render();
    },
    up() {
      endStroke();
    },
  });

  /** The key holding a keyboard stroke, so its release ends it. */
  let strokeKey: string | undefined;
  const onKeyUp = (event: KeyboardEvent) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === strokeKey) {
      strokeKey = undefined;
      endStroke();
    }
  };
  window.addEventListener('keyup', onKeyUp);

  const moveCursor = (dr: number, dc: number) => {
    if (!state) return;
    const size = n();
    cursor = {
      row: Math.min(Math.max(cursor.row + dr, 0), size - 1),
      col: Math.min(Math.max(cursor.col + dc, 0), size - 1),
    };
    if (stroke) extendStroke(cursor);
    render();
    const mark = state.marks[cursor.row]?.[cursor.col] ?? 'blank';
    ui.announcer.textContent = `Row ${String(cursor.row + 1)}, column ${String(cursor.col + 1)}: ${mark}. Row clue ${state.clues.rows[cursor.row]?.join(' ') || '0'}, column clue ${state.clues.cols[cursor.col]?.join(' ') || '0'}.`;
  };

  ctx.input.onKeys(keyMap, (action, event) => {
    // Space and Enter on one of the game's own buttons press that button.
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
    if (!state || !ui.message.hidden) {
      if (state && !ui.message.hidden && action === 'fill') ui.next.click();
      return;
    }
    ui.root.classList.add('nonogram-keyboard');
    if (action === 'up') moveCursor(-1, 0);
    else if (action === 'down') moveCursor(1, 0);
    else if (action === 'left') moveCursor(0, -1);
    else if (action === 'right') moveCursor(0, 1);
    else if (action === 'undo' || action === 'redo') {
      const next = action === 'undo' ? undo(state) : redo(state);
      if (next !== state) ctx.sound.play(undoSound);
      apply(next, true);
    } else if (action === 'clear') {
      apply(setCell(state, cursor, 'blank'));
    } else if (!event.repeat) {
      strokeKey = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      startStroke(cursor, action === 'cross' ? 'crossed' : 'filled');
      if (event.key === 'Enter') {
        strokeKey = undefined;
        endStroke();
      }
    }
  });

  // ── Buttons ──────────────────────────────────────────────────────────────

  const onTile = (event: Event) => {
    const tile = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-id]',
    );
    const puzzle = puzzles.find((p) => p.id === tile?.dataset.id);
    if (puzzle) openPuzzle(puzzle);
  };
  const onMode = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-mode]',
    );
    mode = button?.dataset.mode === 'crossed' ? 'crossed' : 'filled';
    ctx.storage.set(MODE_KEY, mode);
    render();
  };
  const onUndo = () => {
    if (!state) return;
    const next = undo(state);
    if (next !== state) ctx.sound.play(undoSound);
    apply(next, true);
  };
  const onRedo = () => {
    if (!state) return;
    const next = redo(state);
    if (next !== state) ctx.sound.play(undoSound);
    apply(next, true);
  };
  const onNext = () => {
    const next = nextPuzzle();
    if (next) openPuzzle(next);
    else showList();
  };
  ui.groups.addEventListener('click', onTile);
  for (const button of ui.modes) button.addEventListener('click', onMode);
  ui.undo.addEventListener('click', onUndo);
  ui.redo.addEventListener('click', onRedo);
  ui.back.addEventListener('click', showList);
  ui.next.addEventListener('click', onNext);

  // Reopen the last puzzle if it's still in progress.
  const current = ctx.storage.get(CURRENT_KEY);
  const resume = puzzles.find((p) => p.id === current && !solved.has(p.id));
  if (resume) openPuzzle(resume);
  else showList();

  return {
    unmount() {
      clearInterval(ticker);
      syncClock();
      saveProgress();
      resizeObserver?.disconnect();
      window.removeEventListener('keyup', onKeyUp);
      ui.groups.removeEventListener('click', onTile);
      for (const button of ui.modes)
        button.removeEventListener('click', onMode);
      ui.undo.removeEventListener('click', onUndo);
      ui.redo.removeEventListener('click', onRedo);
      ui.back.removeEventListener('click', showList);
      ui.next.removeEventListener('click', onNext);
      ui.root.remove();
    },
    restart: reset,
    pause() {
      paused = true;
      syncClock();
      saveProgress();
    },
    resume() {
      paused = false;
      syncClock();
    },
  };
}
