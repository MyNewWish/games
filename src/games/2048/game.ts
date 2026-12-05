import type { GameContext, GameInstance } from '../../platform';
import {
  isFinished,
  keepPlaying,
  move,
  newGame,
  restore,
  serialize,
  type Direction,
  type GameState,
} from './rules';
import { moveSound } from './sounds';
import './game-2048.css';

const GAME_KEY = 'game';
const BEST_KEY = 'best';

/** Matches the slide transition in `game-2048.css`. */
const SLIDE_MS = 100;

const keyMap: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

const isScore = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

function build(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'g2048';
  root.innerHTML = `
    <div class="g2048-top">
      <div class="g2048-score-box">
        <span class="g2048-score-label">Score</span>
        <span class="g2048-score"></span>
      </div>
      <div class="g2048-score-box">
        <span class="g2048-score-label">Best</span>
        <span class="g2048-best"></span>
      </div>
    </div>
    <div class="g2048-board">
      ${'<div class="g2048-cell"></div>'.repeat(16)}
      <div class="g2048-tiles"></div>
      <div class="g2048-message" hidden>
        <p class="g2048-message-text"></p>
        <div class="g2048-message-buttons">
          <button type="button" class="g2048-button g2048-keep-going">Keep going</button>
          <button type="button" class="g2048-button g2048-try-again">Try again</button>
        </div>
      </div>
    </div>
    <p class="g2048-hint">Swipe, drag, or use the arrow keys or WASD. Join equal numbers to reach <strong>2048</strong>!</p>
    <p class="g2048-visually-hidden" aria-live="polite"></p>`;
  container.append(root);
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`2048 is missing ${selector}`);
    return element;
  };
  return {
    root,
    board: find('.g2048-board'),
    tiles: find('.g2048-tiles'),
    score: find('.g2048-score'),
    best: find('.g2048-best'),
    message: find('.g2048-message'),
    messageText: find('.g2048-message-text'),
    keepGoing: find('.g2048-keep-going'),
    tryAgain: find('.g2048-try-again'),
    announcer: find('[aria-live]'),
  };
}

export function mount(container: HTMLElement, ctx: GameContext): GameInstance {
  const view = build(container);
  const saved = restore(ctx.storage.get(GAME_KEY));
  let state: GameState = saved && !saved.over ? saved : newGame(Math.random);
  const savedBest = ctx.storage.get(BEST_KEY);
  let best = Math.max(isScore(savedBest) ? savedBest : 0, state.score);

  /** Tile elements on the board, by tile id. */
  const elements = new Map<number, HTMLElement>();
  /** Tiles that merged away: they finish sliding, then go. */
  let leaving: HTMLElement[] = [];
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;

  const removeLeaving = () => {
    clearTimeout(leaveTimer);
    for (const element of leaving) element.remove();
    leaving = [];
  };

  const place = (element: HTMLElement, row: number, col: number) => {
    element.style.setProperty('--g2048-row', String(row));
    element.style.setProperty('--g2048-col', String(col));
  };

  const createTile = (
    value: number,
    row: number,
    col: number,
    kind: 'new' | 'merged',
  ) => {
    const element = document.createElement('div');
    element.className = `g2048-tile g2048-tile-${kind}`;
    element.dataset.value = String(Math.min(value, 4096));
    element.dataset.digits = String(Math.min(String(value).length, 5));
    element.textContent = String(value);
    place(element, row, col);
    view.tiles.append(element);
    return element;
  };

  const renderTiles = () => {
    removeLeaving();
    const present = new Set<number>();
    state.board.forEach((cells, row) => {
      cells.forEach((tile, col) => {
        if (!tile) return;
        present.add(tile.id);
        const existing = elements.get(tile.id);
        if (existing) {
          place(existing, row, col);
          return;
        }
        if (tile.mergedFrom) {
          for (const id of tile.mergedFrom) {
            const source = elements.get(id);
            if (!source) continue;
            place(source, row, col);
            elements.delete(id);
            leaving.push(source);
          }
        }
        const kind = tile.mergedFrom ? 'merged' : 'new';
        elements.set(tile.id, createTile(tile.value, row, col, kind));
      });
    });
    for (const [id, element] of elements) {
      if (!present.has(id)) {
        element.remove();
        elements.delete(id);
      }
    }
    if (leaving.length > 0) leaveTimer = setTimeout(removeLeaving, SLIDE_MS);
  };

  const showMessage = () => {
    const over = state.over;
    const won = state.won && !state.keepPlaying;
    if (!over && !won) {
      view.message.hidden = true;
      return;
    }
    const text = over ? 'Game over!' : 'You win!';
    view.message.hidden = false;
    view.message.dataset.kind = over ? 'over' : 'won';
    view.messageText.textContent = text;
    view.keepGoing.hidden = over;
    view.announcer.textContent = `${text} Score ${String(state.score)}.`;
    (over ? view.tryAgain : view.keepGoing).focus({ preventScroll: true });
  };

  let shownScore = state.score;
  const showScores = (animate: boolean) => {
    const gained = state.score - shownScore;
    shownScore = state.score;
    view.score.textContent = String(state.score);
    view.best.textContent = String(best);
    if (animate && gained > 0) {
      const addition = document.createElement('span');
      addition.className = 'g2048-score-addition';
      addition.textContent = `+${String(gained)}`;
      addition.addEventListener('animationend', () => {
        addition.remove();
      });
      view.score.append(addition);
    }
  };

  const save = () => {
    ctx.storage.set(GAME_KEY, serialize(state));
    ctx.storage.set(BEST_KEY, best);
  };

  const update = (next: GameState, animate: boolean) => {
    if (next === state && animate) return;
    state = next;
    best = Math.max(best, state.score);
    save();
    renderTiles();
    showScores(animate);
    showMessage();
  };

  const moveTiles = (direction: Direction) => {
    if (isFinished(state)) return;
    const before = state;
    update(move(state, direction, Math.random), true);
    const sound = moveSound(before, state);
    if (sound) ctx.sound.play(sound);
  };

  const startOver = () => {
    for (const element of elements.values()) element.remove();
    elements.clear();
    removeLeaving();
    view.announcer.textContent = '';
    update(newGame(Math.random), false);
    // Drop focus from the hidden overlay button; keys on the page body reach the game.
    if (view.root.contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
  };

  const onKeepGoing = () => {
    update(keepPlaying(state), false);
  };
  view.keepGoing.addEventListener('click', onKeepGoing);
  view.tryAgain.addEventListener('click', startOver);

  ctx.input.onSwipe(view.root, moveTiles);
  ctx.input.onKeys(keyMap, moveTiles);
  update(state, false);

  return {
    unmount() {
      removeLeaving();
      view.keepGoing.removeEventListener('click', onKeepGoing);
      view.tryAgain.removeEventListener('click', startOver);
      view.root.remove();
    },
    restart: startOver,
  };
}
