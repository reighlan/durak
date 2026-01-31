import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UserState {
  playerId: string | null;
  playerName: string;
  setPlayerId: (id: string) => void;
  setPlayerName: (name: string) => void;
}

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      playerId: null,
      playerName: '',
      setPlayerId: (id) => set({ playerId: id }),
      setPlayerName: (name) => set({ playerName: name }),
    }),
    {
      name: 'durak-user',
    }
  )
);
