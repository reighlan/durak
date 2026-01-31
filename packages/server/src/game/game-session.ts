import {
  GameEngine,
  GameState,
  GameConfig,
  Player,
  GameAction,
  ClientGameState,
  AIDifficulty,
} from '@durak/shared';
import { v4 as uuidv4 } from 'uuid';
import type { AIStrategy } from '../ai/ai-strategy.js';
import { createAIStrategy } from '../ai/ai-factory.js';

export interface GameSessionPlayer {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  aiStrategy?: AIStrategy;
  isConnected: boolean;
}

export class GameSession {
  readonly id: string;
  private state: GameState;
  private engine: GameEngine;
  private sessionPlayers: Map<string, GameSessionPlayer>;
  private onStateChange?: (state: GameState) => void;
  private onAIAction?: (playerId: string, action: GameAction) => void;
  private aiThinkingDelay: number = 1000; // ms

  constructor(
    config: GameConfig,
    players: GameSessionPlayer[],
    onStateChange?: (state: GameState) => void,
    onAIAction?: (playerId: string, action: GameAction) => void
  ) {
    this.id = uuidv4();
    this.engine = new GameEngine();
    this.onStateChange = onStateChange;
    this.onAIAction = onAIAction;

    // Store session players
    this.sessionPlayers = new Map();
    for (const p of players) {
      const sessionPlayer: GameSessionPlayer = {
        ...p,
        aiStrategy: p.isAI && p.aiDifficulty
          ? createAIStrategy(p.aiDifficulty)
          : undefined,
      };
      this.sessionPlayers.set(p.id, sessionPlayer);
    }

    // Create game engine players
    const enginePlayers: Player[] = players.map(p => ({
      id: p.id,
      name: p.name,
      type: p.isAI ? 'ai' : 'human',
      aiDifficulty: p.aiDifficulty,
      hand: [],
      isConnected: p.isConnected,
    }));

    this.state = this.engine.createGame(this.id, config, enginePlayers);

    // If first player is AI, schedule their turn
    setTimeout(() => this.scheduleAITurn(), 500);
  }

  getState(): GameState {
    return this.state;
  }

  getClientState(playerId: string): ClientGameState {
    return this.engine.toClientState(this.state, playerId);
  }

  validateAction(action: GameAction): { valid: boolean; error?: string } {
    return this.engine.validateAction(this.state, action);
  }

  applyAction(action: GameAction): { success: boolean; error?: string } {
    const validation = this.engine.validateAction(this.state, action);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    try {
      this.state = this.engine.applyAction(this.state, action);
      this.onStateChange?.(this.state);

      // Check if AI needs to act
      this.scheduleAITurn();

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  getValidActions(playerId: string): readonly GameAction[] {
    return this.engine.getValidActions(this.state, playerId);
  }

  isPlayerTurn(playerId: string): boolean {
    if (this.state.phase !== 'playing') return false;

    const isAttacker = this.state.players[this.state.attackerIndex].id === playerId;
    const isDefender = this.state.players[this.state.defenderIndex].id === playerId;
    const player = this.state.players.find(p => p.id === playerId);

    if (!player || player.hand.length === 0) return false;

    // Defender can always act if there are undefended cards
    if (isDefender && this.state.table.undefended.length > 0) {
      return true;
    }

    // During 'adding' phase, any non-defender who hasn't passed can act
    if (this.state.turnPhase === 'adding' && !isDefender) {
      return !this.state.passedPlayers.includes(playerId);
    }

    // Attacker can act if it's attacking phase
    if (isAttacker && this.state.turnPhase === 'attacking') {
      return true;
    }

    // Non-defenders can throw in cards while defender is defending
    if (this.state.turnPhase === 'defending' && !isDefender) {
      return true;
    }

    return false;
  }

  private scheduleAITurn(): void {
    if (this.state.phase !== 'playing') return;

    // During 'adding' phase, wait for human players to act first
    if (this.state.turnPhase === 'adding') {
      const humanPlayersWhoCanAct = Array.from(this.sessionPlayers.entries())
        .filter(([playerId, sp]) => {
          if (sp.isAI) return false;
          if (this.state.players[this.state.defenderIndex].id === playerId) return false;
          if (this.state.passedPlayers.includes(playerId)) return false;
          const player = this.state.players.find(p => p.id === playerId);
          return player && player.hand.length > 0;
        });

      // If there are human players who can still act, wait for them
      if (humanPlayersWhoCanAct.length > 0) {
        return;
      }
    }

    // Find which AI player(s) can act
    for (const [playerId, sessionPlayer] of this.sessionPlayers) {
      if (!sessionPlayer.isAI || !sessionPlayer.aiStrategy) continue;
      if (!this.isPlayerTurn(playerId)) continue;

      // Schedule AI action with delay
      setTimeout(() => {
        this.executeAITurn(playerId, sessionPlayer.aiStrategy!);
      }, this.aiThinkingDelay);

      // Only one AI acts at a time
      break;
    }
  }

  private executeAITurn(playerId: string, strategy: AIStrategy): void {
    if (this.state.phase !== 'playing') return;
    if (!this.isPlayerTurn(playerId)) return;

    const validActions = this.getValidActions(playerId);
    if (validActions.length === 0) return;

    const action = strategy.selectAction(this.state, playerId, validActions);
    if (!action) return;

    const result = this.applyAction(action);
    if (result.success) {
      this.onAIAction?.(playerId, action);
    }
  }

  setPlayerConnected(playerId: string, isConnected: boolean): void {
    const sessionPlayer = this.sessionPlayers.get(playerId);
    if (sessionPlayer) {
      sessionPlayer.isConnected = isConnected;
    }

    // Update game state
    const playerIndex = this.state.players.findIndex(p => p.id === playerId);
    if (playerIndex >= 0) {
      const newPlayers = this.state.players.map((p, i) =>
        i === playerIndex ? { ...p, isConnected } : p
      );
      this.state = { ...this.state, players: newPlayers };
    }
  }

  isGameOver(): boolean {
    return this.state.phase === 'finished';
  }

  getWinner(): string | null {
    return this.state.winner;
  }

  getDurak(): string | null {
    if (this.state.phase !== 'finished') return null;

    // The durak is the last player with cards
    const playersWithCards = this.state.players.filter(p => p.hand.length > 0);
    return playersWithCards[0]?.id ?? null;
  }
}
