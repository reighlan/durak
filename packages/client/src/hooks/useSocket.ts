import { useEffect, useRef } from 'react';
import { getSocket, connectSocket, TypedSocket } from '../services/socket';
import { useLobbyStore } from '../store/lobby-store';
import { useGameStore } from '../store/game-store';

export function useSocket() {
  const socketRef = useRef<TypedSocket | null>(null);
  const { setRooms, setCurrentRoom, setConnected, addPlayer, removePlayer, setPlayerReady } =
    useLobbyStore();
  const { setGameState } = useGameStore();

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    // Connection handlers
    socket.on('connect', () => {
      console.log('Connected to server');
      setConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from server');
      setConnected(false);
    });

    // Lobby handlers
    socket.on('lobby:roomList', (rooms) => {
      setRooms(rooms);
    });

    socket.on('lobby:roomState', (state) => {
      setCurrentRoom(state);
    });

    socket.on('lobby:playerJoined', (player) => {
      addPlayer(player);
    });

    socket.on('lobby:playerLeft', (playerId) => {
      removePlayer(playerId);
    });

    socket.on('lobby:playerReady', (playerId, isReady) => {
      setPlayerReady(playerId, isReady);
    });

    socket.on('lobby:gameStarting', () => {
      console.log('Game starting!');
    });

    // Game handlers
    socket.on('game:state', (state) => {
      setGameState(state);
    });

    socket.on('game:ended', (data) => {
      console.log('Game ended:', data);
    });

    // Error handler
    socket.on('error', (message) => {
      console.error('Socket error:', message);
    });

    // Connect
    connectSocket().catch(console.error);

    // Cleanup
    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('lobby:roomList');
      socket.off('lobby:roomState');
      socket.off('lobby:playerJoined');
      socket.off('lobby:playerLeft');
      socket.off('lobby:playerReady');
      socket.off('lobby:gameStarting');
      socket.off('game:state');
      socket.off('game:ended');
      socket.off('error');
    };
  }, [setRooms, setCurrentRoom, setConnected, addPlayer, removePlayer, setPlayerReady, setGameState]);

  return socketRef.current;
}
