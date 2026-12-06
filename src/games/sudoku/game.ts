import type {
  GameContext,
  GameInstance,
  PointerPoint,
  StorageSchema,
} from '../../platform';
import {
  erase,
  hint,
  isGiven,
  place,
  readDifficulty,
  resume,
  serialize,
  startGame,
  status,
  valueAt,
  type Difficulty,
  type GameState,
} from './rules';
import { placeSound, winSound } from './sounds';
import { createPuzzleSource } from './puzzle-source';
import './sudoku.css';

/** Version 1: one saved game per difficulty under `game:<difficulty>`. */
export const storage: StorageSchema = { version: 1 };

const gameKey = (difficulty: Difficulty) => `game:${difficulty}`;
/** The difficulty last picked. */
const levelKey = 'level';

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
  Enter: 'confirm',
  ' ': 'confirm',
  h: 'hint',
  ...Object.fromEntries(
    digits.map((digit) => [String(digit), `digit-${String(digit)}`]),
  ),
};

const rowOf = (index: number) => Math.floor(index / 9);
const colOf = (index: number) => index % 9;

function describeCell(state: GameState, index: number): string {
  const where = `Row ${String(rowOf(index) + 1)}, column ${String(colOf(index) + 1)}`;
  const value = valueAt(state, index);
  if (value === 0) return `${where}: empty`;
  return `${where}: ${String(value)}${isGiven(state, index) ? ', given' : ''}`;
}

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
      <button type="button" class="sudoku-button sudoku-new">New puzzle</button>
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
          <button type="button" class="sudoku-button sudoku-again">New puzzle</button>
        </div>
      </div>
      <div class="sudoku-pad" role="group" aria-label="Number pad">
        ${digits
          .map(
            (digit) =>
              `<button type="button" class="sudoku-button sudoku-key" data-digit="${String(digit)}" aria-label="Enter ${String(digit)}">${String(digit)}</button>`,
          )
          .join('')}
        <button type="button" class="sudoku-button sudoku-key sudoku-erase" data-erase title="Erase (0, Backspace or Delete)">Erase</button>
        <button type="button" class="sudoku-button sudoku-key sudoku-hint" data-hint title="Hint (H)">Hint</button>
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
    again: find('.sudoku-again'),
    pad: find('.sudoku-pad'),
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
  /** The cell the last hint pointed at, highlighted until the next action. */
  let hinted: number | undefined;

  const save = () => {
    if (generating) return;
    ctx.storage.set(gameKey(state.difficulty), { ...serialize(state) });
  };

  const solved = () => status(state).solved;

  const render = () => {
    ui.cells.forEach((cell, index) => {
      const value = valueAt(state, index);
      cell.textContent = value === 0 ? '' : String(value);
      cell.dataset.kind = isGiven(state, index)
        ? 'given'
        : value === 0
          ? 'empty'
          : 'entry';
      cell.classList.toggle('sudoku-selected', index === selected);
      cell.classList.toggle('sudoku-hinted', index === hinted);

      cell.setAttribute('aria-selected', String(index === selected));
      cell.setAttribute('aria-label', describeCell(state, index));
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
    ui.message.hidden = generating || !solved();
  };

  const clearHint = () => {
    hinted = undefined;
    ui.hintText.textContent = '';
  };

  const apply = (next: GameState, digit?: number) => {
    if (generating || next === state || solved()) return;
    clearHint();
    state = next;
    if (solved()) {
      ctx.sound.play(winSound);
      ui.announcer.textContent = 'Solved! Press Enter for a new puzzle.';
    } else if (digit !== undefined) {
      ctx.sound.play(placeSound(digit));
    }
    render();
    save();
  };

  const enter = (digit: number) => {
    apply(place(state, selected, digit), digit);
  };
  const clear = () => {
    apply(erase(state, selected));
  };

  const showHint = () => {
    if (generating || solved()) return;
    const result = hint(state);
    if (!result.hint) return;
    const { index, message } = result.hint;
    selected = index;
    if (result.hint.kind === 'fill') apply(result.state, result.hint.digit);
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

  const startOver = () => {
    generate(difficulty);
  };

  /** Switches difficulty: resumes its saved game, or starts one. */
  const switchTo = (level: Difficulty) => {
    if (level === difficulty) return;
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
    if (generating) return;
    if (solved()) {
      if (action === 'confirm') startOver();
      return;
    }
    if (action === 'up') move(-1, 0);
    else if (action === 'down') move(1, 0);
    else if (action === 'left') move(0, -1);
    else if (action === 'right') move(0, 1);
    else if (action === 'erase') clear();
    else if (action === 'hint') showHint();
    else if (action.startsWith('digit-')) enter(Number(action.slice(6)));
  });

  const onPad = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-digit], [data-erase], [data-hint]',
    );
    if (!button) return;
    if (button.dataset.digit !== undefined) enter(Number(button.dataset.digit));
    else if (button.dataset.hint !== undefined) showHint();
    else clear();
  };
  const onLevel = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-level]',
    );
    const level = readDifficulty(button?.dataset.level);
    if (level) switchTo(level);
  };
  ui.levels.addEventListener('click', onLevel);
  ui.pad.addEventListener('click', onPad);
  ui.newPuzzle.addEventListener('click', startOver);
  ui.again.addEventListener('click', startOver);

  render();
  if (resumed) save();
  else generate(difficulty);

  return {
    unmount() {
      puzzles.dispose();
      ui.levels.removeEventListener('click', onLevel);
      ui.pad.removeEventListener('click', onPad);
      ui.newPuzzle.removeEventListener('click', startOver);
      ui.again.removeEventListener('click', startOver);
      save();
      ui.root.remove();
    },
    restart: startOver,
    pause: save,
  };
}
