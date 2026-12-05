import type { GameContext, GameInstance } from '../../platform';
import { pet, startState, type Reaction, type SitCatState } from './rules';
import { reactionSounds } from './sounds';
import './sit-cat.css';

const PETS_KEY = 'pets';

const announcements: Record<Reaction, string> = {
  smile: 'The cat smiles.',
  jump: 'The cat jumps!',
  jog: 'The cat jogs across the room.',
  stretch: 'The cat stretches and yawns.',
  purr: 'The cat purrs.',
};

const petsText = (pets: number) =>
  `${String(pets)} ${pets === 1 ? 'pet' : 'pets'}`;

/** Our own drawing of a sitting cat; CSS animates its parts. */
const catSvg = `
<svg class="sit-cat-svg" viewBox="0 0 200 200" aria-hidden="true">
  <ellipse cx="100" cy="188" rx="58" ry="7" fill="#d9b88c" />
  <g class="sit-cat-cat">
    <path class="sit-cat-tail" d="M140 178 C176 176 184 140 168 118" fill="none" stroke="#e08a3c" stroke-width="12" stroke-linecap="round" />
    <g class="sit-cat-body">
      <path d="M58 186 C52 140 70 104 100 104 C130 104 148 140 142 186 Z" fill="#f0a24f" />
      <path d="M82 186 C80 152 88 130 100 130 C112 130 120 152 118 186 Z" fill="#fbe3c4" />
      <ellipse cx="78" cy="184" rx="14" ry="8" fill="#f0a24f" />
      <ellipse cx="122" cy="184" rx="14" ry="8" fill="#f0a24f" />
    </g>
    <g class="sit-cat-head">
      <path d="M56 66 L60 22 L88 46 Z" fill="#f0a24f" />
      <path d="M144 66 L140 22 L112 46 Z" fill="#f0a24f" />
      <path d="M63 56 L65 34 L80 47 Z" fill="#f7b3a8" />
      <path d="M137 56 L135 34 L120 47 Z" fill="#f7b3a8" />
      <ellipse cx="100" cy="76" rx="50" ry="42" fill="#f0a24f" />
      <path d="M100 36 L94 52 M100 36 L100 54 M100 36 L106 52" stroke="#d27a2c" stroke-width="4" stroke-linecap="round" />
      <g class="sit-cat-eye-open">
        <ellipse class="sit-cat-eye" cx="80" cy="74" rx="7" ry="9" fill="#3a2a1e" />
        <ellipse class="sit-cat-eye" cx="120" cy="74" rx="7" ry="9" fill="#3a2a1e" />
      </g>
      <g class="sit-cat-happy-eye" fill="none" stroke="#3a2a1e" stroke-width="4" stroke-linecap="round">
        <path d="M72 76 Q80 66 88 76" />
        <path d="M112 76 Q120 66 128 76" />
      </g>
      <ellipse class="sit-cat-blush" cx="68" cy="90" rx="8" ry="5" fill="#f49a8c" />
      <ellipse class="sit-cat-blush" cx="132" cy="90" rx="8" ry="5" fill="#f49a8c" />
      <path d="M95 86 L105 86 L100 92 Z" fill="#c9605a" />
      <path class="sit-cat-mouth" d="M100 92 Q94 99 89 95 M100 92 Q106 99 111 95" fill="none" stroke="#3a2a1e" stroke-width="3" stroke-linecap="round" />
      <path class="sit-cat-smile" d="M88 94 Q100 110 112 94" fill="#c9605a" stroke="#3a2a1e" stroke-width="3" stroke-linecap="round" />
      <g stroke="#3a2a1e" stroke-width="2" stroke-linecap="round" opacity="0.6">
        <path d="M76 92 L50 88 M76 96 L52 100" />
        <path d="M124 92 L150 88 M124 96 L148 100" />
      </g>
    </g>
    <g class="sit-cat-bubble">
      <rect x="138" y="8" width="62" height="28" rx="14" fill="#ffffff" stroke="#e0c49c" stroke-width="2" />
      <text x="169" y="27" text-anchor="middle" font-size="15" font-weight="600" fill="#7a5a40">purr…</text>
    </g>
  </g>
</svg>`;

function build(container: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'sit-cat';
  root.innerHTML = `
    <p class="sit-cat-count"></p>
    ${catSvg}
    <p class="sit-cat-hint">Tap, click, or press Space or Enter to pet the cat</p>
    <p class="sit-cat-visually-hidden" aria-live="polite"></p>`;
  container.append(root);
  const find = (selector: string) => {
    const element = root.querySelector(selector);
    if (!element) throw new Error(`Sit Cat is missing ${selector}`);
    return element;
  };
  return {
    root,
    count: find('.sit-cat-count'),
    cat: find('.sit-cat-svg'),
    announcer: find('[aria-live]'),
  };
}

export function mount(container: HTMLElement, ctx: GameContext): GameInstance {
  const view = build(container);
  let state: SitCatState = startState(ctx.storage.get(PETS_KEY));

  const show = () => {
    view.count.textContent = petsText(state.pets);
    if (state.reaction) {
      // Re-adding the attribute restarts the CSS animation from the beginning.
      view.cat.removeAttribute('data-reaction');
      void view.cat.getBoundingClientRect();
      view.cat.setAttribute('data-reaction', state.reaction);
      view.announcer.textContent = announcements[state.reaction];
    } else {
      view.cat.removeAttribute('data-reaction');
    }
  };

  const petCat = () => {
    state = pet(state, Math.random);
    ctx.storage.set(PETS_KEY, state.pets);
    if (state.reaction) ctx.sound.play(reactionSounds[state.reaction]);
    show();
  };

  // Back to just sitting once a reaction's animation ends (`sit-cat-react-*`
  // keyframes; the idle tail and blink loops never end).
  const onAnimationEnd = (event: AnimationEvent) => {
    if (event.animationName.startsWith('sit-cat-react-')) {
      state = { ...state, reaction: undefined };
      view.cat.removeAttribute('data-reaction');
    }
  };
  view.root.addEventListener('animationend', onAnimationEnd);

  ctx.input.onPointer(view.root, { down: petCat });
  ctx.input.onKeys({ ' ': 'pet', Enter: 'pet' }, petCat);
  show();

  return {
    unmount() {
      view.root.removeEventListener('animationend', onAnimationEnd);
      view.root.remove();
    },
    restart() {
      state = { ...state, reaction: undefined };
      view.announcer.textContent = '';
      show();
    },
    pause() {
      view.root.classList.add('is-paused');
    },
    resume() {
      view.root.classList.remove('is-paused');
    },
  };
}
