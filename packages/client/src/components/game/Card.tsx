import { motion } from 'framer-motion';
import type { Card as CardType, Suit } from '@durak/shared';

interface CardProps {
  card: CardType;
  onClick?: () => void;
  isSelected?: boolean;
  isPlayable?: boolean;
  faceDown?: boolean;
  className?: string;
}

const suitSymbols: Record<Suit, string> = {
  hearts: '\u2665',
  diamonds: '\u2666',
  clubs: '\u2663',
  spades: '\u2660',
};

const suitColors: Record<Suit, string> = {
  hearts: 'text-red-600',
  diamonds: 'text-red-600',
  clubs: 'text-gray-800',
  spades: 'text-gray-800',
};

export function Card({
  card,
  onClick,
  isSelected = false,
  isPlayable = true,
  faceDown = false,
  className = '',
}: CardProps) {
  if (faceDown) {
    return (
      <motion.div
        className={`w-16 h-24 rounded-lg bg-card-back border-2 border-blue-900
          shadow-lg cursor-default ${className}`}
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.2 }}
      >
        <div className="w-full h-full flex items-center justify-center">
          <div className="w-12 h-20 rounded border border-blue-800 bg-gradient-to-br from-blue-800 to-blue-950" />
        </div>
      </motion.div>
    );
  }

  const suitSymbol = suitSymbols[card.suit];
  const colorClass = suitColors[card.suit];

  return (
    <motion.div
      className={`w-16 h-24 rounded-lg bg-card-white border-2
        ${isSelected ? 'border-yellow-400 ring-2 ring-yellow-400' : 'border-gray-300'}
        ${isPlayable ? 'cursor-pointer hover:shadow-xl' : 'cursor-default opacity-75'}
        shadow-lg transition-shadow ${className}`}
      onClick={isPlayable ? onClick : undefined}
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{
        scale: 1,
        opacity: 1,
        y: isSelected ? -8 : 0,
      }}
      whileHover={isPlayable ? { scale: 1.05 } : undefined}
      whileTap={isPlayable ? { scale: 0.95 } : undefined}
      transition={{ duration: 0.15 }}
    >
      <div className={`w-full h-full flex flex-col p-1 ${colorClass}`}>
        <div className="text-sm font-bold leading-none">{card.rank}</div>
        <div className="text-lg leading-none">{suitSymbol}</div>
        <div className="flex-1 flex items-center justify-center">
          <span className="text-2xl">{suitSymbol}</span>
        </div>
        <div className="text-sm font-bold leading-none text-right transform rotate-180">
          {card.rank}
        </div>
      </div>
    </motion.div>
  );
}

interface CardBackProps {
  count?: number;
  className?: string;
}

export function CardBack({ count, className = '' }: CardBackProps) {
  return (
    <div className={`relative ${className}`}>
      <div className="w-16 h-24 rounded-lg bg-card-back border-2 border-blue-900 shadow-lg">
        <div className="w-full h-full flex items-center justify-center">
          <div className="w-12 h-20 rounded border border-blue-800 bg-gradient-to-br from-blue-800 to-blue-950" />
        </div>
      </div>
      {count !== undefined && count > 0 && (
        <div className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-yellow-500 text-black text-xs font-bold flex items-center justify-center">
          {count}
        </div>
      )}
    </div>
  );
}
