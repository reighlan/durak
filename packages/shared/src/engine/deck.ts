import { Card, Suit, SUITS, RANKS, createCard } from '../types/card.js';

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(createCard(suit, rank));
    }
  }
  return deck;
}

export function shuffleDeck(deck: readonly Card[]): Card[] {
  const shuffled = [...deck];
  // Fisher-Yates shuffle
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function drawCards(
  deck: readonly Card[],
  count: number
): { drawn: Card[]; remaining: Card[] } {
  const drawn = deck.slice(0, count);
  const remaining = deck.slice(count);
  return { drawn, remaining };
}

export function findLowestTrump(
  hands: readonly (readonly Card[])[],
  trumpSuit: Suit
): { playerIndex: number; card: Card } | null {
  let lowestTrump: Card | null = null;
  let lowestPlayerIndex = -1;
  let lowestRankValue = Infinity;

  hands.forEach((hand, playerIndex) => {
    for (const card of hand) {
      if (card.suit === trumpSuit) {
        const rankValue = RANKS.indexOf(card.rank);
        if (rankValue < lowestRankValue) {
          lowestRankValue = rankValue;
          lowestTrump = card;
          lowestPlayerIndex = playerIndex;
        }
      }
    }
  });

  if (lowestTrump && lowestPlayerIndex >= 0) {
    return { playerIndex: lowestPlayerIndex, card: lowestTrump };
  }
  return null;
}
