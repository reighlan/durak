import { create } from 'zustand';
import type { RoomInfo, RoomState, RoomPlayer } from '@durak/shared';

interface LobbyState {
  rooms: readonly RoomInfo[];
  currentRoom: RoomState | null;
  isConnected: boolean;
  error: string | null;

  setRooms: (rooms: readonly RoomInfo[]) => void;
  setCurrentRoom: (room: RoomState | null) => void;
  setConnected: (connected: boolean) => void;
  setError: (error: string | null) => void;

  addPlayer: (player: RoomPlayer) => void;
  removePlayer: (playerId: string) => void;
  setPlayerReady: (playerId: string, isReady: boolean) => void;
}

export const useLobbyStore = create<LobbyState>((set) => ({
  rooms: [],
  currentRoom: null,
  isConnected: false,
  error: null,

  setRooms: (rooms) => set({ rooms }),
  setCurrentRoom: (room) => set({ currentRoom: room }),
  setConnected: (connected) => set({ isConnected: connected }),
  setError: (error) => set({ error }),

  addPlayer: (player) =>
    set((state) => {
      if (!state.currentRoom) return state;
      const existing = state.currentRoom.players.find((p) => p.id === player.id);
      if (existing) return state;
      return {
        currentRoom: {
          ...state.currentRoom,
          players: [...state.currentRoom.players, player],
        },
      };
    }),

  removePlayer: (playerId) =>
    set((state) => {
      if (!state.currentRoom) return state;
      return {
        currentRoom: {
          ...state.currentRoom,
          players: state.currentRoom.players.filter((p) => p.id !== playerId),
        },
      };
    }),

  setPlayerReady: (playerId, isReady) =>
    set((state) => {
      if (!state.currentRoom) return state;
      return {
        currentRoom: {
          ...state.currentRoom,
          players: state.currentRoom.players.map((p) =>
            p.id === playerId ? { ...p, isReady } : p
          ),
        },
      };
    }),
}));
