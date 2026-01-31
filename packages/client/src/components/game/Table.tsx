import { motion } from 'framer-motion';
import type { TableState, Card as CardType } from '@durak/shared';
import { Card } from './Card';

interface TableProps {
  table: TableState;
  trumpCard: CardType | null;
  deckCount: number;
  onUndefendedClick?: (card: CardType) => void;
  highlightUndefended?: boolean;
}

export function Table({
  table,
  trumpCard,
  deckCount,
  onUndefendedClick,
  highlightUndefended = false,
}: TableProps) {
  return (
    <div className="flex items-center justify-center gap-8 min-h-[200px]">
      {/* Deck and Trump */}
      <div className="relative w-24 h-32">
        {deckCount > 0 && (
          <>
            {/* Deck stack */}
            <div className="absolute top-0 left-0">
              <div className="w-16 h-24 rounded-lg bg-card-back border-2 border-blue-900 shadow-lg">
                <div className="w-full h-full flex items-center justify-center">
                  <div className="w-12 h-20 rounded border border-blue-800 bg-gradient-to-br from-blue-800 to-blue-950" />
                </div>
              </div>
              <div className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-yellow-500 text-black text-xs font-bold flex items-center justify-center shadow">
                {deckCount}
              </div>
            </div>
            {/* Trump card shown underneath rotated */}
            {trumpCard && (
              <div className="absolute top-4 left-8 transform rotate-90 origin-center">
                <Card card={trumpCard} isPlayable={false} />
              </div>
            )}
          </>
        )}
        {deckCount === 0 && trumpCard && (
          <div className="opacity-50">
            <Card card={trumpCard} isPlayable={false} />
            <div className="text-xs text-center mt-1 text-white/70">Trump</div>
          </div>
        )}
      </div>

      {/* Battle area */}
      <div className="flex gap-4 flex-wrap justify-center max-w-lg">
        {/* Defended pairs */}
        {table.pairs.map((pair, index) => (
          <motion.div
            key={`pair-${index}`}
            className="relative w-20 h-28"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: index * 0.1 }}
          >
            <div className="absolute top-0 left-0">
              <Card card={pair.attack} isPlayable={false} />
            </div>
            {pair.defense && (
              <div className="absolute top-4 left-4">
                <Card card={pair.defense} isPlayable={false} />
              </div>
            )}
          </motion.div>
        ))}

        {/* Undefended cards */}
        {table.undefended.map((card) => (
          <motion.div
            key={`undefended-${card.id}`}
            className={`relative ${highlightUndefended ? 'ring-2 ring-red-500 rounded-lg' : ''}`}
            initial={{ scale: 0.8, opacity: 0, y: -20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card
              card={card}
              isPlayable={!!onUndefendedClick}
              onClick={() => onUndefendedClick?.(card)}
            />
          </motion.div>
        ))}

        {/* Empty state */}
        {table.pairs.length === 0 && table.undefended.length === 0 && (
          <div className="w-32 h-24 rounded-lg border-2 border-dashed border-white/30 flex items-center justify-center text-white/50">
            Play area
          </div>
        )}
      </div>
    </div>
  );
}
