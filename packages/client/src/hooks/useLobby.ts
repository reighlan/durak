import { useCallback } from 'react';
import { getSocket } from '../services/socket';
import { useLobbyStore } from '../store/lobby-store';
import { useUserStore } from '../store/user-store';
import type { GameConfig, AIDifficulty } from '@durak/shared';

export function useLobby() {
  const { rooms, currentRoom, isConnected, error, setError } = useLobbyStore();
  const { setPlayerId } = useUserStore();

  const refreshRooms = useCallback(() => {
    const socket = getSocket();
    socket.emit('lobby:list', (rooms) => {
      useLobbyStore.getState().setRooms(rooms);
    });
  }, []);

  const createRoom = useCallback(
    (playerName: string, roomName: string, config?: Partial<GameConfig>): Promise<string> => {
      return new Promise((resolve, reject) => {
        const socket = getSocket();
        socket.emit('lobby:create', { playerName, roomName, config }, (response) => {
          if (response.success && response.roomId) {
            if (response.playerId) {
              setPlayerId(response.playerId);
            }
            resolve(response.roomId);
          } else {
            setError(response.error || 'Failed to create room');
            reject(new Error(response.error || 'Failed to create room'));
          }
        });
      });
    },
    [setError, setPlayerId]
  );

  const joinRoom = useCallback(
    (playerName: string, roomId: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        const socket = getSocket();
        socket.emit('lobby:join', { playerName, roomId }, (response) => {
          if (response.success) {
            if (response.playerId) {
              setPlayerId(response.playerId);
            }
            resolve();
          } else {
            setError(response.error || 'Failed to join room');
            reject(new Error(response.error || 'Failed to join room'));
          }
        });
      });
    },
    [setError, setPlayerId]
  );

  const leaveRoom = useCallback(() => {
    const socket = getSocket();
    socket.emit('lobby:leave');
    useLobbyStore.getState().setCurrentRoom(null);
  }, []);

  const setReady = useCallback((isReady: boolean) => {
    const socket = getSocket();
    socket.emit('lobby:ready', isReady);
  }, []);

  const addAI = useCallback(
    (difficulty: AIDifficulty): Promise<void> => {
      return new Promise((resolve, reject) => {
        const socket = getSocket();
        socket.emit('lobby:addAI', difficulty, (response) => {
          if (response.success) {
            resolve();
          } else {
            setError(response.error || 'Failed to add AI');
            reject(new Error(response.error || 'Failed to add AI'));
          }
        });
      });
    },
    [setError]
  );

  const removePlayer = useCallback(
    (playerId: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        const socket = getSocket();
        socket.emit('lobby:removePlayer', playerId, (response) => {
          if (response.success) {
            resolve();
          } else {
            setError(response.error || 'Failed to remove player');
            reject(new Error(response.error || 'Failed to remove player'));
          }
        });
      });
    },
    [setError]
  );

  const startGame = useCallback((): Promise<void> => {
    return new Promise((resolve, reject) => {
      const socket = getSocket();
      socket.emit('lobby:startGame', (response) => {
        if (response.success) {
          resolve();
        } else {
          setError(response.error || 'Failed to start game');
          reject(new Error(response.error || 'Failed to start game'));
        }
      });
    });
  }, [setError]);

  return {
    rooms,
    currentRoom,
    isConnected,
    error,
    refreshRooms,
    createRoom,
    joinRoom,
    leaveRoom,
    setReady,
    addAI,
    removePlayer,
    startGame,
  };
}
