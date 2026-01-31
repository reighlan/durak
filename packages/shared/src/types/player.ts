import type { Card } from './card.js';

export type PlayerType = 'human' | 'ai';
export type AIDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface Player {
  readonly id: string;
  readonly name: string;
  readonly type: PlayerType;
  readonly aiDifficulty?: AIDifficulty;
  readonly hand: readonly Card[];
  readonly isConnected: boolean;
}

export interface PublicPlayer {
  readonly id: string;
  readonly name: string;
  readonly type: PlayerType;
  readonly cardCount: number;
  readonly isConnected: boolean;
}

export function toPublicPlayer(player: Player): PublicPlayer {
  return {
    id: player.id,
    name: player.name,
    type: player.type,
    cardCount: player.hand.length,
    isConnected: player.isConnected,
  };
}

export function createPlayer(
  id: string,
  name: string,
  type: PlayerType = 'human',
  aiDifficulty?: AIDifficulty
): Player {
  return {
    id,
    name,
    type,
    aiDifficulty,
    hand: [],
    isConnected: true,
  };
}
