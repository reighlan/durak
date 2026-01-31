import { create } from 'zustand';
import type { ClientGameState, Card, GameAction } from '@durak/shared';

interface GameStore {
  gameState: ClientGameState | null;
  selectedCard: Card | null;
  pendingAction: GameAction | null;
  error: string | null;
  isAnimating: boolean;

  setGameState: (state: ClientGameState | null) => void;
  setSelectedCard: (card: Card | null) => void;
  setPendingAction: (action: GameAction | null) => void;
  setError: (error: string | null) => void;
  setAnimating: (animating: boolean) => void;
  clearGame: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  gameState: null,
  selectedCard: null,
  pendingAction: null,
  error: null,
  isAnimating: false,

  setGameState: (state) => set({ gameState: state, error: null }),
  setSelectedCard: (card) => set({ selectedCard: card }),
  setPendingAction: (action) => set({ pendingAction: action }),
  setError: (error) => set({ error }),
  setAnimating: (animating) => set({ isAnimating: animating }),
  clearGame: () =>
    set({
      gameState: null,
      selectedCard: null,
      pendingAction: null,
      error: null,
      isAnimating: false,
    }),
}));
