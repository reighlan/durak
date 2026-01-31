import type { GameState, GameAction, ClientGameState, GameConfig } from '@durak/shared';
import { GameSession, GameSessionPlayer } from './game-session.js';

export class GameManager {
  private sessions: Map<string, GameSession> = new Map();
  private playerToSession: Map<string, string> = new Map();

  createGame(
    config: GameConfig,
    players: GameSessionPlayer[],
    onStateChange?: (state: GameState) => void,
    onAIAction?: (playerId: string, action: GameAction) => void
  ): GameSession {
    const session = new GameSession(config, players, onStateChange, onAIAction);

    this.sessions.set(session.id, session);
    for (const player of players) {
      this.playerToSession.set(player.id, session.id);
    }

    return session;
  }

  getSession(gameId: string): GameSession | null {
    return this.sessions.get(gameId) ?? null;
  }

  getSessionByPlayerId(playerId: string): GameSession | null {
    const sessionId = this.playerToSession.get(playerId);
    if (!sessionId) return null;
    return this.sessions.get(sessionId) ?? null;
  }

  applyAction(gameId: string, action: GameAction): { success: boolean; error?: string } {
    const session = this.sessions.get(gameId);
    if (!session) {
      return { success: false, error: 'Game not found' };
    }
    return session.applyAction(action);
  }

  getClientState(gameId: string, playerId: string): ClientGameState | null {
    const session = this.sessions.get(gameId);
    if (!session) return null;
    return session.getClientState(playerId);
  }

  getValidActions(gameId: string, playerId: string): readonly GameAction[] {
    const session = this.sessions.get(gameId);
    if (!session) return [];
    return session.getValidActions(playerId);
  }

  setPlayerConnected(playerId: string, isConnected: boolean): void {
    const session = this.getSessionByPlayerId(playerId);
    if (session) {
      session.setPlayerConnected(playerId, isConnected);
    }
  }

  removeGame(gameId: string): void {
    const session = this.sessions.get(gameId);
    if (session) {
      const state = session.getState();
      for (const player of state.players) {
        this.playerToSession.delete(player.id);
      }
      this.sessions.delete(gameId);
    }
  }
}

export const gameManager = new GameManager();
