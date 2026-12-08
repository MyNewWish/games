import { cardOf, type CardId } from './cards';

const colorNames: Record<string, string> = {
  r: 'Red',
  g: 'Green',
  b: 'Blue',
  k: 'Black',
};

const suitNames: Record<string, string> = {
  bam: 'Bam',
  crack: 'Crack',
  dot: 'Dot',
};

const windNames: Record<string, string> = {
  n: 'North',
  s: 'South',
  e: 'East',
  w: 'West',
};

const gemNames: Record<string, string> = {
  r: 'Garnet',
  g: 'Jade',
  b: 'Topaz',
  k: 'Quartz',
};

/** The number suit a shadow of each color darkens. */
const shadowSuits: Record<string, string> = {
  r: 'Crack',
  g: 'Bam',
  b: 'Dot',
};

const mutationSwaps: Record<string, string> = {
  mutation1: 'Crack and Bam',
  mutation2: 'Dot and Crack',
  mutation3: 'Bam and Dot',
};

const color = (rank: string) => colorNames[rank] ?? '';
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const lower = (rank: string) => color(rank).toLowerCase();

/** A tile's name, as the guide line and screen readers say it. */
export function tileName(cardId: CardId): string {
  const card = cardOf(cardId);
  switch (card.suit) {
    case 'bam':
    case 'crack':
    case 'dot':
      return `${suitNames[card.suit] ?? ''} ${card.rank}`;
    case 'wind':
      return `${windNames[card.rank] ?? ''} Wind`;
    case 'gem':
      return gemNames[card.rank] ?? 'Gem';
    case 'mutation':
      return `${mutationSwaps[card.id] ?? ''} Mutation`;
    case 'flower':
    case 'phoenix':
    case 'joker':
      return capital(card.suit);
    default:
      return `${color(card.rank)} ${capital(card.suit)}`;
  }
}

/** What a special tile does, in a sentence; `null` for plain tiles. */
export function tilePower(cardId: CardId): string | null {
  const card = cardOf(cardId);
  const tint = lower(card.rank);
  switch (card.suit) {
    case 'wind':
      return `Clear it and a gust blows the upper tiles one step ${(windNames[card.rank] ?? '').toLowerCase()}.`;
    case 'dragon':
      return `Clear it to start a dragon run: each ${tint} pair after it scores more.`;
    case 'flower':
      return 'Pairs with any flower. It is red, green and blue.';
    case 'frog':
      return `Pick it, then a ${tint} tile, and the frog hops on top. Pairs with the ${tint} lotus.`;
    case 'lotus':
      return `Pick a ${tint} tile, then the lotus, and the tile hops onto it. Pairs with the ${tint} frog.`;
    case 'sparrow':
      return `Pick it, then a ${tint} tile, to swap places. Any tile picked before a sparrow swaps with it.`;
    case 'phoenix':
      return 'Clear it to start a phoenix run: numbers in a row (8, 9, 1, 2…) score more.';
    case 'taijitu':
      return 'Clear two touching taijitu on one level for triple points.';
    case 'mutation':
      return `Clear it to swap ${mutationSwaps[card.id] ?? 'two suits'} on every tile.`;
    case 'element':
      return `${color(card.rank)} tiles score more while it is uncovered, and more again while it is free.`;
    case 'gem':
      return card.rank === 'b'
        ? 'Clear it and, until the next pair, blue tiles are topaz: free whenever uncovered.'
        : `Clear it and, until the next pair, ${tint} tiles are ${(gemNames[card.rank] ?? '').toLowerCase()}, worth more points.`;
    case 'joker':
      return 'Clear it to re-deal the rest of the board.';
    case 'shadow':
      return `While it is free, ${shadowSuits[card.rank] ?? ''} tiles turn black.`;
    default:
      return null;
  }
}

/** Base points for one tile of this card. */
export const tilePoints = (cardId: CardId) => cardOf(cardId).points;
