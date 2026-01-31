import { useState } from 'react';
import { motion } from 'framer-motion';
import { useLobby } from '../../hooks/useLobby';
import { useUserStore } from '../../store/user-store';
import type { AIDifficulty } from '@durak/shared';

interface RoomLobbyProps {
  onLeave: () => void;
  onGameStart: () => void;
}

export function RoomLobby({ onLeave, onGameStart }: RoomLobbyProps) {
  const { currentRoom, setReady, addAI, removePlayer, startGame, leaveRoom } = useLobby();
  const playerId = useUserStore((s) => s.playerId);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!currentRoom) {
    return <div className="text-white text-center">Loading room...</div>;
  }

  const me = currentRoom.players.find((p) => p.id === playerId);
  const isHost = me?.isHost ?? false;
  const isReady = me?.isReady ?? false;

  const allReady = currentRoom.players.every((p) => p.isReady || p.isAI);
  const canStart =
    isHost &&
    allReady &&
    currentRoom.players.length >= currentRoom.config.minPlayers;

  const handleToggleReady = () => {
    setReady(!isReady);
  };

  const handleAddAI = async (difficulty: AIDifficulty) => {
    try {
      await addAI(difficulty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add AI');
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    try {
      await removePlayer(playerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove player');
    }
  };

  const handleStartGame = async () => {
    setIsStarting(true);
    setError(null);
    try {
      await startGame();
      onGameStart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start game');
    } finally {
      setIsStarting(false);
    }
  };

  const handleLeave = () => {
    leaveRoom();
    onLeave();
  };

  return (
    <div className="max-w-lg mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-white">{currentRoom.name}</h2>
        <span className="text-white/60 text-sm">Room: {currentRoom.id}</span>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-500/20 border border-red-500 rounded-lg text-red-200 text-sm">
          {error}
        </div>
      )}

      {/* Game settings */}
      <div className="mb-6 p-4 bg-white/10 rounded-lg">
        <div className="text-white/80 text-sm">
          <span className="font-semibold">Variant:</span> {currentRoom.config.variant}
        </div>
        <div className="text-white/80 text-sm">
          <span className="font-semibold">Players:</span> {currentRoom.players.length}/
          {currentRoom.config.maxPlayers}
        </div>
      </div>

      {/* Player list */}
      <div className="space-y-2 mb-6">
        <h3 className="text-lg font-semibold text-white/80">Players</h3>
        {currentRoom.players.map((player) => (
          <motion.div
            key={player.id}
            className="p-3 bg-white/10 rounded-lg flex items-center justify-between"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-3 h-3 rounded-full ${
                  player.isReady ? 'bg-green-500' : 'bg-yellow-500'
                }`}
              />
              <div>
                <span className="text-white">
                  {player.name}
                  {player.isHost && (
                    <span className="ml-2 text-xs text-yellow-400">(Host)</span>
                  )}
                  {player.isAI && (
                    <span className="ml-2 text-xs text-blue-400">
                      (AI - {player.aiDifficulty})
                    </span>
                  )}
                </span>
              </div>
            </div>
            {isHost && player.id !== me?.id && (
              <button
                onClick={() => handleRemovePlayer(player.id)}
                className="text-red-400 hover:text-red-300 text-sm"
              >
                Remove
              </button>
            )}
          </motion.div>
        ))}
      </div>

      {/* Add AI buttons (host only) */}
      {isHost && currentRoom.players.length < currentRoom.config.maxPlayers && (
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-white/80 mb-2">Add AI Player</h3>
          <div className="flex gap-2 flex-wrap">
            {(['easy', 'medium', 'hard', 'expert'] as AIDifficulty[]).map((difficulty) => (
              <motion.button
                key={difficulty}
                onClick={() => handleAddAI(difficulty)}
                className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded transition-colors capitalize"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                {difficulty}
              </motion.button>
            ))}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-4">
        <motion.button
          onClick={handleLeave}
          className="flex-1 px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          Leave Room
        </motion.button>

        {!isHost && (
          <motion.button
            onClick={handleToggleReady}
            className={`flex-1 px-4 py-2 ${
              isReady
                ? 'bg-yellow-600 hover:bg-yellow-700'
                : 'bg-green-600 hover:bg-green-700'
            } text-white rounded-lg font-semibold transition-colors`}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            {isReady ? 'Not Ready' : 'Ready'}
          </motion.button>
        )}

        {isHost && (
          <motion.button
            onClick={handleStartGame}
            disabled={!canStart || isStarting}
            className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-semibold transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            {isStarting ? 'Starting...' : 'Start Game'}
          </motion.button>
        )}
      </div>

      {isHost && !canStart && (
        <p className="text-center text-white/50 text-sm mt-4">
          {currentRoom.players.length < currentRoom.config.minPlayers
            ? `Need at least ${currentRoom.config.minPlayers} players to start`
            : 'Waiting for all players to be ready'}
        </p>
      )}
    </div>
  );
}
