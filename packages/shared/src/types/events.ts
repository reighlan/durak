import type { ClientGameState, GameConfig } from './game-state.js';
import type { GameAction } from './actions.js';
import type { AIDifficulty } from './player.js';

// Room/Lobby types
export interface RoomInfo {
  readonly id: string;
  readonly name: string;
  readonly hostId: string;
  readonly playerCount: number;
  readonly maxPlayers: number;
  readonly config: GameConfig;
  readonly status: 'waiting' | 'playing' | 'finished';
}

export interface RoomPlayer {
  readonly id: string;
  readonly name: string;
  readonly isHost: boolean;
  readonly isReady: boolean;
  readonly isAI: boolean;
  readonly aiDifficulty?: AIDifficulty;
}

export interface RoomState {
  readonly id: string;
  readonly name: string;
  readonly hostId: string;
  readonly players: readonly RoomPlayer[];
  readonly config: GameConfig;
  readonly status: 'waiting' | 'playing' | 'finished';
}

// Client -> Server Events
export interface ClientToServerEvents {
  // Lobby events
  'lobby:create': (
    data: { playerName: string; roomName: string; config?: Partial<GameConfig> },
    callback: (response: { success: boolean; roomId?: string; playerId?: string; error?: string }) => void
  ) => void;

  'lobby:join': (
    data: { playerName: string; roomId: string },
    callback: (response: { success: boolean; playerId?: string; error?: string }) => void
  ) => void;

  'lobby:leave': () => void;

  'lobby:list': (
    callback: (rooms: readonly RoomInfo[]) => void
  ) => void;

  'lobby:ready': (isReady: boolean) => void;

  'lobby:addAI': (
    difficulty: AIDifficulty,
    callback: (response: { success: boolean; error?: string }) => void
  ) => void;

  'lobby:removePlayer': (
    playerId: string,
    callback: (response: { success: boolean; error?: string }) => void
  ) => void;

  'lobby:startGame': (
    callback: (response: { success: boolean; error?: string }) => void
  ) => void;

  // Game events
  'game:action': (
    action: GameAction,
    callback: (response: { success: boolean; error?: string }) => void
  ) => void;

  'game:getState': (
    callback: (state: ClientGameState | null) => void
  ) => void;

  // Connection events
  'player:reconnect': (
    data: { playerId: string; roomId: string },
    callback: (response: { success: boolean; error?: string }) => void
  ) => void;
}

// Server -> Client Events
export interface ServerToClientEvents {
  // Lobby events
  'lobby:roomList': (rooms: readonly RoomInfo[]) => void;
  'lobby:roomState': (state: RoomState) => void;
  'lobby:playerJoined': (player: RoomPlayer) => void;
  'lobby:playerLeft': (playerId: string) => void;
  'lobby:playerReady': (playerId: string, isReady: boolean) => void;
  'lobby:gameStarting': () => void;

  // Game events
  'game:state': (state: ClientGameState) => void;
  'game:actionResult': (data: { success: boolean; error?: string }) => void;
  'game:turnStart': (data: { attackerId: string; defenderId: string }) => void;
  'game:turnEnd': (data: { defenderPickedUp: boolean }) => void;
  'game:playerOut': (playerId: string) => void;
  'game:ended': (data: { winnerId: string | null; durakId: string }) => void;

  // Connection events
  'player:disconnected': (playerId: string) => void;
  'player:reconnected': (playerId: string) => void;

  // Error
  'error': (message: string) => void;
}

// Socket data stored on connection
export interface SocketData {
  playerId: string;
  playerName: string;
  roomId: string | null;
}
