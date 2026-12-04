/** Everything the cat can do when petted. */
export const reactions = ['smile', 'jump', 'jog', 'stretch', 'purr'] as const;

export type Reaction = (typeof reactions)[number];

/** Returns a number in [0, 1), like `Math.random`. */
export type Random = () => number;

export interface SitCatState {
  /** How many times the cat has been petted, ever (saved). */
  readonly pets: number;
  /** What the cat is doing now; `undefined` while it just sits. */
  readonly reaction: Reaction | undefined;
}

/** A random reaction, never the same as `previous`, so every pet looks different. */
export function pickReaction(random: Random, previous?: Reaction): Reaction {
  const choices = reactions.filter((reaction) => reaction !== previous);
  const index = Math.min(
    Math.floor(random() * choices.length),
    choices.length - 1,
  );
  return choices[Math.max(index, 0)] ?? 'smile';
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** The cat sitting still, with the saved pets count (or 0 if it isn't valid). */
export function startState(savedPets: unknown): SitCatState {
  return { pets: isCount(savedPets) ? savedPets : 0, reaction: undefined };
}

/** One pet: the count goes up and the cat reacts. */
export function pet(state: SitCatState, random: Random): SitCatState {
  return {
    pets: state.pets + 1,
    reaction: pickReaction(random, state.reaction),
  };
}
