import type { Card, Suit } from './card.js';
import type { Player, PublicPlayer } from './player.js';

export type GameVariant = 'classic' | 'podkidnoy' | 'perevodnoy';

export type GamePhase =
  | 'waiting' // Waiting for players
  | 'playing' // Game in progress
  | 'finished'; // Game over

export type TurnPhase =
  | 'attacking' // Attacker is playing cards
  | 'defending' // Defender must respond
  | 'adding' // Others can add cards (podkidnoy)
  | 'passing'; // Waiting for pass/pickup decision

export interface TablePair {
  readonly attack: Card;
  readonly defense: Card | null;
}

export interface TableState {
  readonly pairs: readonly TablePair[];
  readonly undefended: readonly Card[]; // Cards that haven't been defended yet
}

export interface GameConfig {
  readonly variant: GameVariant;
  readonly maxPlayers: number;
  readonly minPlayers: number;
  readonly initialHandSize: number;
  readonly maxTableCards: number; // Max attack cards (usually 6 or defender's hand size)
}

export const DEFAULT_CONFIG: GameConfig = {
  variant: 'classic',
  maxPlayers: 6,
  minPlayers: 2,
  initialHandSize: 6,
  maxTableCards: 6,
};

export interface GameState {
  readonly id: string;
  readonly config: GameConfig;
  readonly phase: GamePhase;
  readonly turnPhase: TurnPhase;
  readonly players: readonly Player[];
  readonly deck: readonly Card[];
  readonly trumpCard: Card | null; // The revealed trump card (under deck)
  readonly trumpSuit: Suit;
  readonly table: TableState;
  readonly attackerIndex: number;
  readonly defenderIndex: number;
  readonly currentPlayerIndex: number; // Who can currently act
  readonly passedPlayers: readonly string[]; // Players who passed this turn
  readonly winner: string | null; // Player ID of winner (loser is "durak")
  readonly turnNumber: number;
}

// State sent to a specific player (hides other hands)
export interface ClientGameState {
  readonly id: string;
  readonly config: GameConfig;
  readonly phase: GamePhase;
  readonly turnPhase: TurnPhase;
  readonly players: readonly PublicPlayer[];
  readonly myHand: readonly Card[];
  readonly myPlayerId: string;
  readonly deckCount: number;
  readonly trumpCard: Card | null;
  readonly trumpSuit: Suit;
  readonly table: TableState;
  readonly attackerIndex: number;
  readonly defenderIndex: number;
  readonly currentPlayerIndex: number;
  readonly passedPlayers: readonly string[];
  readonly winner: string | null;
  readonly turnNumber: number;
  readonly canAct: boolean; // Whether this player can take an action
}

export function getNextPlayerIndex(
  currentIndex: number,
  playerCount: number,
  skip: number = 1
): number {
  return (currentIndex + skip) % playerCount;
}

export function getDefenderIndex(
  attackerIndex: number,
  playerCount: number
): number {
  return getNextPlayerIndex(attackerIndex, playerCount);
}
