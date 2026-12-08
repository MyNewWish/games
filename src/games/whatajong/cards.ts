/** Tile colors: red, green, blue and black. */
export type Color = 'r' | 'g' | 'b' | 'k';

export type Suit =
  | 'bam'
  | 'crack'
  | 'dot'
  | 'wind'
  | 'dragon'
  | 'flower'
  | 'phoenix'
  | 'mutation'
  | 'joker'
  | 'element'
  | 'taijitu'
  | 'frog'
  | 'gem'
  | 'lotus'
  | 'sparrow'
  | 'shadow';

/** A tile face. Two tiles with the same card make a pair. */
export type Card = {
  readonly id: string;
  readonly suit: Suit;
  /** `1`–`9` for the number suits, a color or wind direction, or empty. */
  readonly rank: string;
  readonly colors: readonly Color[];
  /** Base points for clearing one tile of this card. */
  readonly points: number;
};

export type CardId = string;

const card = (
  id: string,
  suit: Suit,
  rank: string,
  colors: readonly Color[],
  points: number,
): Card => ({ id, suit, rank, colors, points });

const numbers = (suit: 'bam' | 'crack' | 'dot', color: Color) =>
  ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((rank) =>
    card(`${suit}${rank}`, suit, rank, [color], 1),
  );

/** The tile groups of the original game, with its points and colors. */
export const bams = numbers('bam', 'g');
export const cracks = numbers('crack', 'r');
export const dots = numbers('dot', 'b');
export const winds = (['n', 'w', 's', 'e'] as const).map((rank) =>
  card(`wind${rank}`, 'wind', rank, ['k'], 3),
);
export const dragons = (['r', 'g', 'b', 'k'] as const).map((rank) =>
  card(`dragon${rank}`, 'dragon', rank, [rank], 2),
);
export const flowers = ['1', '2', '3'].map((rank) =>
  card(`flower${rank}`, 'flower', '', ['r', 'g', 'b'], 4),
);
export const frogs = (['r', 'b', 'g'] as const).map((rank) =>
  card(`frog${rank}`, 'frog', rank, [rank], 2),
);
export const lotuses = (['r', 'b', 'g'] as const).map((rank) =>
  card(`lotus${rank}`, 'lotus', rank, [rank], 2),
);
export const sparrows = (['r', 'b', 'g'] as const).map((rank) =>
  card(`sparrow${rank}`, 'sparrow', rank, [rank], 2),
);
export const shadows = (['r', 'b', 'g'] as const).map((rank) =>
  card(`shadow${rank}`, 'shadow', rank, [rank, 'k'], 10),
);
export const phoenixes = [card('phoenix', 'phoenix', '', ['k'], 2)];
export const taijitus = (['r', 'g', 'b'] as const).map((rank) =>
  card(`taijitu${rank}`, 'taijitu', rank, [rank], 8),
);
export const mutations = [
  card('mutation1', 'mutation', '', ['r', 'g'], 4),
  card('mutation2', 'mutation', '', ['b', 'r'], 4),
  card('mutation3', 'mutation', '', ['g', 'b'], 4),
];
export const elements = (['r', 'g', 'b', 'k'] as const).map((rank) =>
  card(`element${rank}`, 'element', rank, [rank], 5),
);
export const gems = (['r', 'g', 'b', 'k'] as const).map((rank) =>
  card(`gem${rank}`, 'gem', rank, [rank], 6),
);
export const jokers = [card('joker', 'joker', '', ['g', 'r', 'b', 'k'], 8)];

const allCards = [
  ...bams,
  ...cracks,
  ...dots,
  ...winds,
  ...dragons,
  ...flowers,
  ...frogs,
  ...lotuses,
  ...sparrows,
  ...shadows,
  ...phoenixes,
  ...taijitus,
  ...mutations,
  ...elements,
  ...gems,
  ...jokers,
];

const cardsById = new Map(allCards.map((c) => [c.id, c]));

export const isCardId = (id: unknown): id is CardId =>
  typeof id === 'string' && cardsById.has(id);

/** The card with this id. Ids come from this catalog, so it always exists. */
export function cardOf(id: CardId): Card {
  const found = cardsById.get(id);
  if (!found) throw new Error(`Unknown Whatajong card ${id}`);
  return found;
}

export const isNumberSuit = (suit: Suit): suit is 'bam' | 'crack' | 'dot' =>
  suit === 'bam' || suit === 'crack' || suit === 'dot';
