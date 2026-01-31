import { motion } from 'framer-motion';
import { useGame } from '../../hooks/useGame';
import { Hand } from './Hand';
import { Table } from './Table';
import { PlayerArea } from './PlayerArea';

export function GameBoard() {
  const {
    gameState,
    selectedCard,
    error,
    isMyTurn,
    isAttacker,
    isDefender,
    handleCardClick,
    handleTableCardClick,
    pickUp,
    pass,
  } = useGame();

  if (!gameState) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-white text-xl">Loading game...</div>
      </div>
    );
  }

  const otherPlayers = gameState.players.filter((p) => p.id !== gameState.myPlayerId);

  // Position other players around the table
  const getPlayerPosition = (index: number, total: number): 'top' | 'left' | 'right' => {
    if (total === 1) return 'top';
    if (total === 2) return index === 0 ? 'left' : 'right';
    if (index === 0) return 'left';
    if (index === total - 1) return 'right';
    return 'top';
  };

  const canPickUp = isDefender && gameState.table.undefended.length > 0;

  // Can pass when: non-defender, cards on table, all defended, haven't passed yet
  const tableHasCards = gameState.table.pairs.length > 0 || gameState.table.undefended.length > 0;
  const hasAlreadyPassed = gameState.passedPlayers.includes(gameState.myPlayerId);
  const canPass = !isDefender && tableHasCards && gameState.table.undefended.length === 0 && !hasAlreadyPassed;

  // Check if human can add cards (for notification)
  const canAddCards = !isDefender && tableHasCards && gameState.table.undefended.length === 0 && !hasAlreadyPassed;

  return (
    <div className="h-screen flex flex-col bg-felt p-4">
      {/* Game status */}
      <div className="text-center mb-4">
        <div className="text-white/80 text-sm">
          Turn {gameState.turnNumber} |
          {isMyTurn ? (
            <span className="text-yellow-400 ml-1">Your turn</span>
          ) : canAddCards ? (
            <span className="text-green-400 ml-1">You can add cards or pass</span>
          ) : (
            <span className="ml-1">
              Waiting for {gameState.players[gameState.currentPlayerIndex]?.name}
            </span>
          )}
        </div>
        <div className="text-xs text-white/60">
          Trump: {gameState.trumpSuit} | Deck: {gameState.deckCount} cards
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <motion.div
          className="bg-red-600/90 text-white text-center py-2 px-4 rounded-lg mx-auto max-w-md mb-4"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Error: {error}
        </motion.div>
      )}

      {/* Notification banner when human can add cards */}
      {canAddCards && !isAttacker && (
        <motion.div
          className="bg-green-600/90 text-white text-center py-2 px-4 rounded-lg mx-auto max-w-md mb-4"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Defense successful! You can add cards with matching ranks or pass.
        </motion.div>
      )}

      {/* Other players */}
      <div className="flex justify-around items-start mb-8 px-8">
        {otherPlayers.map((player, index) => (
          <PlayerArea
            key={player.id}
            player={player}
            isAttacker={gameState.players[gameState.attackerIndex]?.id === player.id}
            isDefender={gameState.players[gameState.defenderIndex]?.id === player.id}
            isCurrentPlayer={gameState.players[gameState.currentPlayerIndex]?.id === player.id}
            position={getPlayerPosition(index, otherPlayers.length)}
          />
        ))}
      </div>

      {/* Table */}
      <div className="flex-1 flex items-center justify-center">
        <Table
          table={gameState.table}
          trumpCard={gameState.trumpCard}
          deckCount={gameState.deckCount}
          onUndefendedClick={isDefender && selectedCard ? handleTableCardClick : undefined}
          highlightUndefended={isDefender && !!selectedCard}
        />
      </div>

      {/* Action buttons */}
      <div className="flex justify-center gap-4 my-4">
        {canPickUp && (
          <motion.button
            className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold transition-colors"
            onClick={pickUp}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Pick Up
          </motion.button>
        )}
        {canPass && (
          <motion.button
            className="px-6 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-semibold transition-colors"
            onClick={pass}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Pass / Done
          </motion.button>
        )}
      </div>

      {/* My hand */}
      <div className="mt-auto pb-4">
        <div className="text-center text-white/60 text-sm mb-2">
          Your cards ({gameState.myHand.length})
          {isAttacker && ' - Attacking'}
          {isDefender && ' - Defending'}
        </div>
        <Hand
          cards={gameState.myHand}
          selectedCard={selectedCard}
          onCardClick={handleCardClick}
          trumpSuit={gameState.trumpSuit}
          isPlayable={isMyTurn}
        />
      </div>

      {/* Game over overlay */}
      {gameState.phase === 'finished' && (
        <motion.div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <motion.div
            className="bg-felt-light p-8 rounded-xl text-center"
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
          >
            <h2 className="text-3xl font-bold text-white mb-4">Game Over!</h2>
            {gameState.winner === gameState.myPlayerId ? (
              <p className="text-green-400 text-xl">You won!</p>
            ) : gameState.winner ? (
              <p className="text-white text-xl">
                {gameState.players.find((p) => p.id === gameState.winner)?.name} won!
              </p>
            ) : (
              <p className="text-yellow-400 text-xl">It's a draw!</p>
            )}
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}
