import type { GameContext, GameInstance, PointerPoint } from '../../platform';
import { cardOf, isNumberSuit } from './cards';
import { MAP_HEIGHT, MAP_WIDTH } from './map';
import {
  availablePairs,
  difficulties,
  freeTiles,
  isTaijituActive,
  materialOf,
  newGame,
  restore,
  select,
  serialize,
  shadowedSuitsOf,
  status,
  type Difficulty,
  type GameState,
  type Outcome,
  type Status,
  type Tile,
} from './rules';
import {
  dealSound,
  dragonSound,
  effectSounds,
  hintSound,
  jumpSounds,
  loseSound,
  matchSound,
  phoenixSound,
  pickSound,
  shakeSound,
  winSound,
} from './sounds';
import { tileName, tilePoints, tilePower } from './tile-guide';
import './whatajong.css';

const images = import.meta.glob<string>('./tiles/*.webp', {
  eager: true,
  import: 'default',
});
const imageOf = (name: string) => images[`./tiles/${name}.webp`] ?? '';

const GAME_KEY = 'game';
const LEVEL_KEY = 'difficulty';
const STATS_KEY = 'stats';

/** A tile is 9 wide by 13 tall; its side is a tenth of its height. */
const TILE_RATIO = 13 / 9;
const SIDE_RATIO = 0.1;
const MAX_TILE_WIDTH = 72;
const TILES_ACROSS = MAP_WIDTH / 2;
const TILES_DOWN = MAP_HEIGHT / 2;
const CLEAR_MS = 380;
const FLOAT_MS = 900;
const HINT_MS = 2400;

const levelNames: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

const colorNames: Record<string, string> = {
  r: 'Red',
  g: 'Green',
  b: 'Blue',
  k: 'Black',
};

type Action =
  'up' | 'down' | 'left' | 'right' | 'pick' | 'hint' | 'cancel' | Difficulty;

const steps: Record<'up' | 'down' | 'left' | 'right', [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

const keyMap: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  ' ': 'pick',
  Enter: 'pick',
  h: 'hint',
  Escape: 'cancel',
  '1': 'easy',
  '2': 'medium',
  '3': 'hard',
};

type LevelStats = { played: number; won: number; best: number | null };
type Stats = { [level in Difficulty]: LevelStats };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isLevel = (value: unknown): value is Difficulty =>
  difficulties.includes(value as Difficulty);

function readStats(saved: unknown): Stats {
  const stats = {} as Stats;
  for (const level of difficulties) {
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

const plural = (count: number, word: string) =>
  `${String(count)} ${word}${count === 1 ? '' : 's'}`;

function build(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'whatajong';
  root.innerHTML = `
    <div class="whatajong-top">
      <div class="whatajong-levels" role="group" aria-label="Difficulty">
        ${difficulties
          .map(
            (level, i) =>
              `<button type="button" class="whatajong-button whatajong-level" data-level="${level}" title="${levelNames[level]} (${String(i + 1)})">${levelNames[level]}</button>`,
          )
          .join('')}
      </div>
      <button type="button" class="whatajong-button whatajong-hint" title="Show a pair (H)">Hint</button>
    </div>
    <div class="whatajong-hud">
      <span class="whatajong-stat"><span class="whatajong-stat-label">Score</span><b class="whatajong-score">0</b></span>
      <span class="whatajong-stat"><span class="whatajong-stat-label">Tiles</span><b class="whatajong-tiles-left">0</b></span>
      <span class="whatajong-stat"><span class="whatajong-stat-label">Pairs</span><b class="whatajong-pairs">0</b></span>
    </div>
    <div class="whatajong-runs" aria-label="Bonuses"></div>
    <div class="whatajong-area">
      <div class="whatajong-board" role="group" aria-label="Board"></div>
      <div class="whatajong-message" hidden>
        <p class="whatajong-message-text"></p>
        <button type="button" class="whatajong-button whatajong-again">New game</button>
      </div>
    </div>
    <p class="whatajong-guide"></p>
    <p class="whatajong-record"></p>
    <p class="whatajong-visually-hidden" aria-live="polite"></p>`;
  container.append(root);
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`Whatajong is missing ${selector}`);
    return element;
  };
  return {
    root,
    levelButtons: [...root.querySelectorAll<HTMLElement>('.whatajong-level')],
    hint: find('.whatajong-hint'),
    score: find('.whatajong-score'),
    tilesLeft: find('.whatajong-tiles-left'),
    pairs: find('.whatajong-pairs'),
    runs: find('.whatajong-runs'),
    area: find('.whatajong-area'),
    board: find('.whatajong-board'),
    message: find('.whatajong-message'),
    messageText: find('.whatajong-message-text'),
    again: find('.whatajong-again'),
    guide: find('.whatajong-guide'),
    record: find('.whatajong-record'),
    announcer: find('[aria-live]'),
  };
}

/** Restarts a CSS animation class on an element. */
function replay(element: Element | undefined, className: string) {
  if (!element) return;
  element.classList.remove(className);
  // Reading the layout makes the browser notice the class came off.
  element.getBoundingClientRect();
  element.classList.add(className);
}

export function mount(container: HTMLElement, ctx: GameContext): GameInstance {
  const ui = build(container);
  const savedLevel = ctx.storage.get(LEVEL_KEY);
  let level: Difficulty = isLevel(savedLevel) ? savedLevel : 'easy';
  let stats = readStats(ctx.storage.get(STATS_KEY));

  const saved = restore(ctx.storage.get(GAME_KEY));
  let state: GameState =
    saved && status(saved) === 'playing' ? saved : newGame(level, Math.random);
  level = state.difficulty;

  /** Levels of padding above and left of the board, for stacked tiles. */
  let depth = 1;
  let tileWidth = 40;
  let cursor: string | null = null;
  let hovered: string | null = null;
  let hint: readonly string[] = [];
  let keyboard = false;
  const elements = new Map<string, HTMLElement>();
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const later = (ms: number, run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
    }, ms);
    timers.add(timer);
  };

  const geometry = () => {
    const w = tileWidth;
    const h = w * TILE_RATIO;
    const side = Math.max(2, Math.round(h * SIDE_RATIO));
    return { w, h, side };
  };

  /** Where a tile's face sits on the board, in pixels. */
  const faceOf = (tile: Tile) => {
    const { w, h, side } = geometry();
    return {
      left: depth * side + (tile.x * w) / 2 - tile.z * side,
      top: depth * side + (tile.y * h) / 2 - tile.z * side,
      w,
      h,
    };
  };

  const save = () => {
    ctx.storage.set(GAME_KEY, serialize(state));
  };

  const tileById = (id: string | null) =>
    id === null ? undefined : state.tiles.find((tile) => tile.id === id);

  const describe = (tile: Tile) => {
    const power = tilePower(tile.cardId);
    const points = tilePoints(tile.cardId);
    return `${tileName(tile.cardId)} · ${plural(points, 'point')}${power ? ` · ${power}` : ''}`;
  };

  const createTile = (tile: Tile) => {
    const element = document.createElement('div');
    element.className = 'whatajong-tile';
    element.dataset.id = tile.id;
    element.innerHTML =
      '<div class="whatajong-face"><img class="whatajong-art" alt="" draggable="false"></div>';
    ui.board.append(element);
    elements.set(tile.id, element);
    return element;
  };

  const renderRuns = () => {
    const pills: string[] = [];
    if (state.dragonRun) {
      pills.push(
        `<span class="whatajong-pill" data-color="${state.dragonRun.color}">${colorNames[state.dragonRun.color] ?? ''} dragon ×${String(state.dragonRun.combo)}</span>`,
      );
    }
    if (state.phoenixRun) {
      const next = state.phoenixRun.number;
      const after =
        next === null
          ? 'any number'
          : `next ${String(next === 9 ? 1 : next + 1)}`;
      pills.push(
        `<span class="whatajong-pill" data-color="k">Phoenix ×${String(state.phoenixRun.combo * 2)} · ${after}</span>`,
      );
    }
    if (state.temporaryMaterial) {
      pills.push(
        `<span class="whatajong-pill" data-material="${state.temporaryMaterial}">${state.temporaryMaterial[0]?.toUpperCase() ?? ''}${state.temporaryMaterial.slice(1)}</span>`,
      );
    }
    ui.runs.innerHTML = pills.join('');
  };

  const render = () => {
    const free = new Set(freeTiles(state).map((tile) => tile.id));
    const shadowed = shadowedSuitsOf(state);
    const live = new Set(state.tiles.map((tile) => tile.id));
    for (const [id, element] of elements) {
      if (!live.has(id)) {
        element.remove();
        elements.delete(id);
      }
    }
    if (cursor !== null && !free.has(cursor)) cursor = null;
    if (keyboard && cursor === null) cursor = nearestFree();
    for (const tile of state.tiles) {
      const element = elements.get(tile.id) ?? createTile(tile);
      const card = cardOf(tile.cardId);
      const isFree = free.has(tile.id);
      const active = card.suit === 'taijitu' && isTaijituActive(state, tile);
      let image = tile.cardId;
      if (card.suit === 'element')
        image = `${tile.cardId}${isFree ? '1' : '2'}`;
      if (card.suit === 'taijitu')
        image = `${tile.cardId}${active ? '2' : '1'}`;
      const face = element.firstElementChild ?? undefined;
      if (element.dataset.image !== image) {
        element.querySelector('img')?.setAttribute('src', imageOf(image));
        // A card that changes under the player (joker, mutation) flips.
        if (element.dataset.card && element.dataset.card !== tile.cardId) {
          replay(face, 'whatajong-flip');
        }
        element.dataset.image = image;
        element.dataset.card = tile.cardId;
      }
      const { left, top } = faceOf(tile);
      element.style.transform = `translate(${String(left)}px, ${String(top)}px)`;
      element.style.zIndex = String(tile.z * 100 + tile.x * 2 + tile.y * 3);
      element.dataset.free = String(isFree);
      element.dataset.material = materialOf(state, tile);
      element.toggleAttribute('data-selected', state.selected === tile.id);
      element.toggleAttribute('data-cursor', keyboard && cursor === tile.id);
      element.toggleAttribute('data-hover', hovered === tile.id && isFree);
      element.toggleAttribute('data-hint', hint.includes(tile.id));
      element.toggleAttribute(
        'data-shadowed',
        isNumberSuit(card.suit) && shadowed.has(card.suit),
      );
      let glow = '';
      if (isFree && (card.suit === 'element' || card.suit === 'shadow')) {
        glow = card.rank;
      }
      if (active) glow = card.rank;
      if (glow) element.dataset.glow = glow;
      else delete element.dataset.glow;
    }

    const now = status(state);
    ui.score.textContent = String(state.points);
    ui.tilesLeft.textContent = String(state.tiles.length);
    ui.pairs.textContent = String(availablePairs(state).length);
    ui.root.dataset.status = now;
    ui.hint.toggleAttribute('disabled', now !== 'playing');
    renderRuns();
    for (const button of ui.levelButtons) {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.level === level),
      );
    }
    const shown =
      tileById(keyboard ? cursor : null) ??
      tileById(hovered) ??
      tileById(state.selected);
    ui.guide.textContent = shown
      ? describe(shown)
      : 'Pick two free matching tiles to clear them. A tile is free when nothing covers it and its left or right side is open.';
    const entry = stats[level];
    ui.record.textContent = `${levelNames[level]}: cleared ${String(entry.won)} of ${plural(entry.played, 'game')}${entry.best === null ? '' : ` · best ${String(entry.best)} points`}`;
  };

  /** Fits the board to the space it has. */
  const layout = () => {
    const width = ui.area.clientWidth;
    const height = ui.area.clientHeight;
    if (width === 0 || height === 0) return;
    const pad = (depth + 1) * TILE_RATIO * SIDE_RATIO;
    const byWidth = width / (TILES_ACROSS + pad);
    const byHeight = height / (TILES_DOWN * TILE_RATIO + pad);
    tileWidth = Math.max(
      12,
      Math.floor(Math.min(byWidth, byHeight, MAX_TILE_WIDTH)),
    );
    const { w, h, side } = geometry();
    ui.board.style.width = `${String(TILES_ACROSS * w + (depth + 1) * side)}px`;
    ui.board.style.height = `${String(TILES_DOWN * h + (depth + 1) * side)}px`;
    ui.board.style.setProperty('--whatajong-w', `${String(w)}px`);
    ui.board.style.setProperty('--whatajong-h', `${String(h)}px`);
    ui.board.style.setProperty('--whatajong-side', `${String(side)}px`);
    render();
  };
  const resizeObserver =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(layout);
  resizeObserver?.observe(ui.area);

  const recordEnd = (now: Status) => {
    const entry = stats[level];
    const best = entry.best === null || state.points > entry.best;
    stats = {
      ...stats,
      [level]: {
        played: entry.played + 1,
        won: entry.won + (now === 'won' ? 1 : 0),
        best: best ? state.points : entry.best,
      },
    };
    ctx.storage.set(STATS_KEY, stats);
    const points = plural(state.points, 'point');
    const text =
      now === 'won'
        ? `Board cleared! ${points}.${best ? ' New best!' : ''}`
        : `No pairs left. ${points}.${best ? ' New best!' : ''}`;
    ui.messageText.textContent = text;
    ui.message.dataset.kind = now;
    ui.message.hidden = false;
    ui.announcer.textContent = text;
    ctx.sound.play(now === 'won' ? winSound : loseSound);
    later(0, () => {
      ui.again.focus();
    });
  };

  /** Floats the points a cleared tile scored up from where it was. */
  const floatPoints = (tile: Tile, points: number) => {
    const { left, top, w, h } = faceOf(tile);
    const label = document.createElement('span');
    label.className = 'whatajong-float';
    label.textContent = `+${String(points)}`;
    label.style.left = `${String(left + w / 2)}px`;
    label.style.top = `${String(top + h / 2)}px`;
    ui.board.append(label);
    later(FLOAT_MS, () => {
      label.remove();
    });
  };

  /** Lets the cleared tiles' elements play their exit, then drops them. */
  const clearTiles = (tiles: readonly Tile[]) => {
    for (const tile of tiles) {
      const element = elements.get(tile.id);
      if (!element) continue;
      elements.delete(tile.id);
      element.classList.add('whatajong-cleared');
      element.removeAttribute('data-selected');
      element.removeAttribute('data-hint');
      element.removeAttribute('data-cursor');
      later(CLEAR_MS, () => {
        element.remove();
      });
    }
  };

  const shake = (ids: readonly string[]) => {
    for (const id of ids) {
      replay(
        elements.get(id)?.firstElementChild ?? undefined,
        'whatajong-shake',
      );
    }
  };

  const playOutcome = (before: GameState, outcome: Outcome) => {
    switch (outcome.kind) {
      case 'ignored':
        return;
      case 'selected':
        ctx.sound.play(pickSound);
        return;
      case 'deselected':
        ctx.sound.play(shakeSound);
        if (before.selected) shake([before.selected]);
        return;
      case 'mismatch':
        ctx.sound.play(shakeSound);
        shake(outcome.tiles.map((tile) => tile.id));
        return;
      case 'jump':
        ctx.sound.play(jumpSounds[outcome.jump]);
        for (const id of outcome.moved) {
          replay(
            elements.get(id)?.firstElementChild ?? undefined,
            'whatajong-hop',
          );
        }
        ui.announcer.textContent = `The ${outcome.jump} jumps.`;
        return;
      case 'match': {
        const combo = Math.max(
          state.dragonRun?.combo ?? 0,
          (state.phoenixRun?.combo ?? 0) * 2,
        );
        ctx.sound.play(matchSound(combo));
        if (state.dragonRun && state.dragonRun.combo === 1) {
          ctx.sound.play(dragonSound);
        }
        if (state.phoenixRun && state.phoenixRun.combo === 1) {
          ctx.sound.play(phoenixSound);
        }
        for (const effect of outcome.effects) {
          ctx.sound.play(effectSounds[effect]);
        }
        clearTiles(outcome.cleared);
        outcome.cleared.forEach((tile, i) => {
          floatPoints(tile, outcome.points[i] ?? 0);
        });
        const scored = outcome.points[0] + outcome.points[1];
        ui.announcer.textContent = `Cleared ${tileName(outcome.cleared[1].cardId)}, ${plural(scored, 'point')}.`;
        return;
      }
    }
  };

  const pick = (id: string) => {
    const before = state;
    const result = select(state, id, Math.random);
    if (result.outcome.kind === 'ignored') return;
    state = result.state;
    hint = [];
    playOutcome(before, result.outcome);
    const now = status(state);
    if (now !== 'playing') recordEnd(now);
    render();
    save();
  };

  const startOver = (nextLevel = level) => {
    level = nextLevel;
    ctx.storage.set(LEVEL_KEY, level);
    state = newGame(level, Math.random);
    hint = [];
    hovered = null;
    cursor = null;
    for (const element of elements.values()) element.remove();
    elements.clear();
    ui.message.hidden = true;
    depth = Math.max(...state.tiles.map((tile) => tile.z)) + 1;
    ctx.sound.play(dealSound);
    ui.announcer.textContent = `New ${levelNames[level]} game.`;
    layout();
    render();
    save();
  };

  const showHint = () => {
    const pair = availablePairs(state).sort(
      (a, b) => b[0].z + b[1].z - (a[0].z + a[1].z),
    )[0];
    if (!pair) return;
    hint = [pair[0].id, pair[1].id];
    ctx.sound.play(hintSound);
    ui.announcer.textContent = `Try ${tileName(pair[0].cardId)} and ${tileName(pair[1].cardId)}.`;
    render();
    const shown = hint;
    later(HINT_MS, () => {
      if (hint !== shown) return;
      hint = [];
      render();
    });
  };

  // --- Pointer: tap or click a free tile. -------------------------------

  /** The topmost tile whose face is under the point. */
  const tileAt = (point: PointerPoint): Tile | undefined => {
    let best: Tile | undefined;
    for (const tile of state.tiles) {
      const { left, top, w, h } = faceOf(tile);
      if (point.x < left || point.x > left + w) continue;
      if (point.y < top || point.y > top + h) continue;
      const order = (t: Tile) => t.z * 100 + t.x * 2 + t.y * 3;
      if (!best || order(tile) > order(best)) best = tile;
    }
    return best;
  };

  let pressed: string | undefined;
  ctx.input.onPointer(ui.board, {
    down(point) {
      keyboard = false;
      pressed = ui.message.hidden ? tileAt(point)?.id : undefined;
    },
    move(point) {
      if (point.kind !== 'mouse') return;
      const id = tileAt(point)?.id ?? null;
      if (id === hovered) return;
      hovered = id;
      render();
    },
    up(point) {
      const start = pressed;
      pressed = undefined;
      if (start === undefined || tileAt(point)?.id !== start) return;
      if (point.kind !== 'mouse') hovered = null;
      pick(start);
    },
  });
  const onLeave = () => {
    if (hovered === null) return;
    hovered = null;
    render();
  };
  ui.board.addEventListener('pointerleave', onLeave);

  // --- Keyboard: move a cursor between free tiles. --------------------------

  const centerOf = (tile: Tile) => {
    const { left, top, w, h } = faceOf(tile);
    return { x: left + w / 2, y: top + h / 2 };
  };

  function nearestFree(): string | null {
    const target = tileById(cursor) ?? tileById(state.selected);
    const free = freeTiles(state);
    const from = target
      ? centerOf(target)
      : {
          x: ui.board.clientWidth / 2,
          y: ui.board.clientHeight / 2,
        };
    let best: string | null = null;
    let bestDistance = Infinity;
    for (const tile of free) {
      const at = centerOf(tile);
      const distance = Math.hypot(at.x - from.x, at.y - from.y);
      if (distance < bestDistance) {
        best = tile.id;
        bestDistance = distance;
      }
    }
    return best;
  }

  const moveCursor = (dx: number, dy: number) => {
    const current = tileById(cursor);
    if (!current) {
      cursor = nearestFree();
      return;
    }
    const from = centerOf(current);
    let best: string | null = null;
    let bestScore = Infinity;
    for (const tile of freeTiles(state)) {
      if (tile.id === current.id) continue;
      const at = centerOf(tile);
      const along = (at.x - from.x) * dx + (at.y - from.y) * dy;
      const across = Math.abs((at.x - from.x) * dy + (at.y - from.y) * dx);
      if (along <= 1) continue;
      const score = along + across * 2;
      if (score < bestScore) {
        best = tile.id;
        bestScore = score;
      }
    }
    if (best !== null) cursor = best;
  };

  ctx.input.onKeys(keyMap, (action) => {
    if (isLevel(action)) {
      startOver(action);
      return;
    }
    if (!ui.message.hidden) {
      if (action === 'pick') startOver();
      return;
    }
    const wasKeyboard = keyboard;
    keyboard = true;
    hovered = null;
    if (action === 'hint') {
      showHint();
      return;
    }
    if (action === 'cancel') {
      if (state.selected !== null) {
        state = { ...state, selected: null };
        save();
      }
    } else if (action === 'pick') {
      if (cursor === null) cursor = nearestFree();
      else pick(cursor);
    } else if (!wasKeyboard || cursor === null) {
      cursor = nearestFree();
    } else {
      moveCursor(...steps[action]);
    }
    render();
    const tile = tileById(cursor);
    if (tile && action !== 'pick')
      ui.announcer.textContent = tileName(tile.cardId);
  });

  // --- Buttons. -------------------------------------------------------------

  const onLevel = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-level]',
    );
    if (button && isLevel(button.dataset.level))
      startOver(button.dataset.level);
  };
  const onHint = () => {
    showHint();
  };
  const onAgain = () => {
    startOver();
  };
  for (const button of ui.levelButtons) {
    button.addEventListener('click', onLevel);
  }
  ui.hint.addEventListener('click', onHint);
  ui.again.addEventListener('click', onAgain);

  depth = Math.max(0, ...state.tiles.map((tile) => tile.z)) + 1;
  ctx.storage.set(LEVEL_KEY, level);
  layout();
  render();
  save();

  return {
    unmount() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      resizeObserver?.disconnect();
      ui.board.removeEventListener('pointerleave', onLeave);
      for (const button of ui.levelButtons) {
        button.removeEventListener('click', onLevel);
      }
      ui.hint.removeEventListener('click', onHint);
      ui.again.removeEventListener('click', onAgain);
      save();
      ui.root.remove();
    },
    restart() {
      startOver();
    },
  };
}
