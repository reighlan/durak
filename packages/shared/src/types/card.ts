export const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Rank = (typeof RANKS)[number];

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
  readonly id: string; // Unique identifier for animations
}

export function createCard(suit: Suit, rank: Rank): Card {
  return {
    suit,
    rank,
    id: `${rank}-${suit}`,
  };
}

export function getRankValue(rank: Rank): number {
  return RANKS.indexOf(rank);
}

export function compareRanks(a: Rank, b: Rank): number {
  return getRankValue(a) - getRankValue(b);
}

export function canBeat(
  attackCard: Card,
  defendCard: Card,
  trumpSuit: Suit
): boolean {
  // Trump beats non-trump
  if (defendCard.suit === trumpSuit && attackCard.suit !== trumpSuit) {
    return true;
  }
  // Non-trump cannot beat trump
  if (attackCard.suit === trumpSuit && defendCard.suit !== trumpSuit) {
    return false;
  }
  // Same suit: higher rank wins
  if (attackCard.suit === defendCard.suit) {
    return compareRanks(defendCard.rank, attackCard.rank) > 0;
  }
  // Different non-trump suits: cannot beat
  return false;
}

export function cardsEqual(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}

export function cardToString(card: Card): string {
  const suitSymbols: Record<Suit, string> = {
    hearts: '\u2665',
    diamonds: '\u2666',
    clubs: '\u2663',
    spades: '\u2660',
  };
  return `${card.rank}${suitSymbols[card.suit]}`;
}
