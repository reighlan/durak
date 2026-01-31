import { useState } from 'react';
import { motion } from 'framer-motion';
import { useLobby } from '../../hooks/useLobby';
import { useUserStore } from '../../store/user-store';
import type { GameVariant } from '@durak/shared';

interface CreateRoomProps {
  onRoomCreated: (roomId: string) => void;
  onCancel: () => void;
}

export function CreateRoom({ onRoomCreated, onCancel }: CreateRoomProps) {
  const { createRoom } = useLobby();
  const { playerName } = useUserStore();
  const [roomName, setRoomName] = useState(`${playerName}'s Room`);
  const [variant, setVariant] = useState<GameVariant>('classic');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!roomName.trim()) {
      setError('Please enter a room name');
      return;
    }
    setIsCreating(true);
    setError(null);
    try {
      const roomId = await createRoom(playerName, roomName, { variant, maxPlayers });
      onRoomCreated(roomId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-6">
      <h2 className="text-2xl font-bold text-white text-center mb-6">Create Room</h2>

      {error && (
        <div className="mb-4 p-3 bg-red-500/20 border border-red-500 rounded-lg text-red-200 text-sm">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="block text-white/80 text-sm mb-2">Room Name</label>
          <input
            type="text"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            placeholder="Enter room name"
            className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/50 focus:outline-none focus:border-white/40"
          />
        </div>

        <div>
          <label className="block text-white/80 text-sm mb-2">Game Variant</label>
          <select
            value={variant}
            onChange={(e) => setVariant(e.target.value as GameVariant)}
            className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white focus:outline-none focus:border-white/40"
          >
            <option value="classic">Classic Durak</option>
            <option value="podkidnoy">Podkidnoy (Throw-in)</option>
            <option value="perevodnoy">Perevodnoy (Transfer)</option>
          </select>
        </div>

        <div>
          <label className="block text-white/80 text-sm mb-2">Max Players</label>
          <select
            value={maxPlayers}
            onChange={(e) => setMaxPlayers(Number(e.target.value))}
            className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white focus:outline-none focus:border-white/40"
          >
            <option value={2}>2 Players</option>
            <option value={3}>3 Players</option>
            <option value={4}>4 Players</option>
            <option value={5}>5 Players</option>
            <option value={6}>6 Players</option>
          </select>
        </div>

        <div className="flex gap-4 pt-4">
          <motion.button
            onClick={onCancel}
            className="flex-1 px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            Cancel
          </motion.button>
          <motion.button
            onClick={handleCreate}
            disabled={isCreating}
            className="flex-1 px-4 py-2 bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 text-white rounded-lg font-semibold transition-colors"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            {isCreating ? 'Creating...' : 'Create Room'}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
