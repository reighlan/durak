import { motion } from 'framer-motion';
import type { PublicPlayer } from '@durak/shared';
import { CardBack } from './Card';

interface PlayerAreaProps {
  player: PublicPlayer;
  isAttacker: boolean;
  isDefender: boolean;
  isCurrentPlayer: boolean;
  position: 'top' | 'left' | 'right';
}

export function PlayerArea({
  player,
  isAttacker,
  isDefender,
  isCurrentPlayer,
  position,
}: PlayerAreaProps) {
  const positionClasses = {
    top: 'flex-col',
    left: 'flex-row',
    right: 'flex-row-reverse',
  };

  const roleLabel = isAttacker ? 'Attacking' : isDefender ? 'Defending' : '';
  const roleColor = isAttacker ? 'text-red-400' : isDefender ? 'text-blue-400' : '';

  return (
    <motion.div
      className={`flex items-center gap-3 ${positionClasses[position]}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      {/* Player info */}
      <div className="text-center">
        <div
          className={`font-semibold text-white ${
            isCurrentPlayer ? 'text-yellow-400' : ''
          } ${!player.isConnected ? 'opacity-50' : ''}`}
        >
          {player.name}
          {player.type === 'ai' && ' (AI)'}
        </div>
        {roleLabel && <div className={`text-xs ${roleColor}`}>{roleLabel}</div>}
        {!player.isConnected && (
          <div className="text-xs text-red-400">Disconnected</div>
        )}
      </div>

      {/* Cards */}
      <div className="flex gap-1">
        {player.cardCount > 0 ? (
          <div className="relative">
            <CardBack count={player.cardCount} />
            {/* Stack effect for multiple cards */}
            {player.cardCount > 1 && (
              <>
                <div className="absolute -top-1 -left-1 w-16 h-24 rounded-lg bg-card-back border-2 border-blue-900 -z-10" />
                {player.cardCount > 2 && (
                  <div className="absolute -top-2 -left-2 w-16 h-24 rounded-lg bg-card-back border-2 border-blue-900 -z-20" />
                )}
              </>
            )}
          </div>
        ) : (
          <div className="w-16 h-24 rounded-lg border-2 border-dashed border-white/30 flex items-center justify-center text-white/50 text-xs">
            Out
          </div>
        )}
      </div>
    </motion.div>
  );
}
