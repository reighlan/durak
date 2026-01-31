import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useLobby } from '../../hooks/useLobby';
import { useUserStore } from '../../store/user-store';

interface RoomListProps {
  onJoinRoom: (roomId: string) => void;
  onCreateRoom: () => void;
}

export function RoomList({ onJoinRoom, onCreateRoom }: RoomListProps) {
  const { rooms, isConnected, refreshRooms, joinRoom } = useLobby();
  const { playerName, setPlayerName } = useUserStore();
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isConnected) {
      refreshRooms();
      const interval = setInterval(refreshRooms, 5000);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [isConnected, refreshRooms]);

  const handleJoin = async (roomId: string) => {
    if (!playerName.trim()) {
      setError('Please enter your name');
      return;
    }
    setJoiningRoomId(roomId);
    setError(null);
    try {
      await joinRoom(playerName, roomId);
      onJoinRoom(roomId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join room');
    } finally {
      setJoiningRoomId(null);
    }
  };

  const availableRooms = rooms.filter((r) => r.status === 'waiting');

  return (
    <div className="max-w-2xl mx-auto p-6">
      <h1 className="text-3xl font-bold text-white text-center mb-8">Durak Card Game</h1>

      {/* Name input */}
      <div className="mb-6">
        <label className="block text-white/80 text-sm mb-2">Your Name</label>
        <input
          type="text"
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder="Enter your name"
          className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/50 focus:outline-none focus:border-white/40"
        />
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-500/20 border border-red-500 rounded-lg text-red-200 text-sm">
          {error}
        </div>
      )}

      {/* Connection status */}
      <div className="flex items-center gap-2 mb-4">
        <div
          className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}
        />
        <span className="text-white/60 text-sm">
          {isConnected ? 'Connected to server' : 'Connecting...'}
        </span>
      </div>

      {/* Create room button */}
      <motion.button
        onClick={onCreateRoom}
        disabled={!isConnected || !playerName.trim()}
        className="w-full mb-6 px-6 py-3 bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-semibold transition-colors"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        Create New Room
      </motion.button>

      {/* Room list */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-white/80">Available Rooms</h2>

        {availableRooms.length === 0 ? (
          <div className="text-center py-8 text-white/50">
            No rooms available. Create one to get started!
          </div>
        ) : (
          availableRooms.map((room) => (
            <motion.div
              key={room.id}
              className="p-4 bg-white/10 rounded-lg flex items-center justify-between"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div>
                <div className="font-semibold text-white">{room.name}</div>
                <div className="text-sm text-white/60">
                  {room.playerCount}/{room.maxPlayers} players | {room.config.variant}
                </div>
              </div>
              <motion.button
                onClick={() => handleJoin(room.id)}
                disabled={
                  !playerName.trim() ||
                  joiningRoomId === room.id ||
                  room.playerCount >= room.maxPlayers
                }
                className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                {joiningRoomId === room.id ? 'Joining...' : 'Join'}
              </motion.button>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
