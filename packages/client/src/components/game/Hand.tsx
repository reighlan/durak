import { motion } from 'framer-motion';
import type { Card as CardType, Suit } from '@durak/shared';
import { cardsEqual, getRankValue } from '@durak/shared';
import { Card } from './Card';

interface HandProps {
  cards: readonly CardType[];
  selectedCard: CardType | null;
  onCardClick: (card: CardType) => void;
  trumpSuit: Suit;
  isPlayable?: boolean;
  playableCards?: readonly CardType[];
}

export function Hand({
  cards,
  selectedCard,
  onCardClick,
  trumpSuit,
  isPlayable = true,
  playableCards,
}: HandProps) {
  // Sort cards: trump first (far left), then by rank descending (highest left)
  const sortedCards = [...cards].sort((a, b) => {
    const aIsTrump = a.suit === trumpSuit;
    const bIsTrump = b.suit === trumpSuit;

    // Trump cards come first
    if (aIsTrump !== bIsTrump) {
      return aIsTrump ? -1 : 1;
    }

    // Within the same trump status, sort by rank descending (highest first)
    const rankDiff = getRankValue(b.rank) - getRankValue(a.rank);
    if (rankDiff !== 0) return rankDiff;

    // If same rank, group by suit for organization
    return a.suit.localeCompare(b.suit);
  });

  const isCardPlayable = (card: CardType) => {
    if (!isPlayable) return false;
    if (!playableCards) return true;
    return playableCards.some((c) => cardsEqual(c, card));
  };

  // Calculate overlap based on number of cards
  const cardWidth = 64; // w-16 = 4rem = 64px
  const maxWidth = 600;
  const totalWidth = cardWidth * cards.length;
  const overlap = totalWidth > maxWidth ? (totalWidth - maxWidth) / (cards.length - 1) : 0;

  return (
    <motion.div
      className="flex justify-center items-end"
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      {sortedCards.map((card, index) => (
        <motion.div
          key={card.id}
          style={{ marginLeft: index === 0 ? 0 : -overlap }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.05 }}
        >
          <Card
            card={card}
            isSelected={selectedCard ? cardsEqual(card, selectedCard) : false}
            isPlayable={isCardPlayable(card)}
            onClick={() => onCardClick(card)}
          />
        </motion.div>
      ))}
    </motion.div>
  );
}
