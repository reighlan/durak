import type { Card } from '../types/card.js';
import { cardsEqual } from '../types/card.js';
import type { Player } from '../types/player.js';
import { toPublicPlayer } from '../types/player.js';
import type {
  GameState,
  GameConfig,
  ClientGameState,
  TableState,
  TablePair,
} from '../types/game-state.js';
import { getNextPlayerIndex, getDefenderIndex } from '../types/game-state.js';
import type { GameAction } from '../types/actions.js';
import { createDeck, shuffleDeck, drawCards, findLowestTrump } from './deck.js';
import type { RuleSet, ValidationResult } from './rules/rule-interface.js';
import { classicRules } from './rules/classic-rules.js';

export interface GameEngineConfig {
  gameConfig: GameConfig;
  ruleSet?: RuleSet;
}

export class GameEngine {
  private readonly ruleSet: RuleSet;

  constructor(ruleSet: RuleSet = classicRules) {
    this.ruleSet = ruleSet;
  }

  createGame(id: string, config: GameConfig, players: Player[]): GameState {
    if (players.length < config.minPlayers || players.length > config.maxPlayers) {
      throw new Error(`Invalid number of players: ${players.length}`);
    }

    // Create and shuffle deck
    let deck = shuffleDeck(createDeck());

    // Deal cards to players
    const playersWithCards = players.map(player => {
      const { drawn, remaining } = drawCards(deck, config.initialHandSize);
      deck = remaining;
      return {
        ...player,
        hand: drawn,
      };
    });

    // Determine trump card (bottom of deck, revealed)
    const trumpCard = deck[deck.length - 1];
    const trumpSuit = trumpCard.suit;

    // Find who has lowest trump to start as attacker
    const lowestTrump = findLowestTrump(
      playersWithCards.map(p => p.hand),
      trumpSuit
    );

    // If no one has trump, first player starts
    const attackerIndex = lowestTrump?.playerIndex ?? 0;
    const defenderIndex = getDefenderIndex(attackerIndex, playersWithCards.length);

    return {
      id,
      config,
      phase: 'playing',
      turnPhase: 'attacking',
      players: playersWithCards,
      deck,
      trumpCard,
      trumpSuit,
      table: { pairs: [], undefended: [] },
      attackerIndex,
      defenderIndex,
      currentPlayerIndex: attackerIndex,
      passedPlayers: [],
      winner: null,
      turnNumber: 1,
    };
  }

  validateAction(state: GameState, action: GameAction): ValidationResult {
    return this.ruleSet.validateAction(state, action);
  }

  getValidActions(state: GameState, playerId: string): readonly GameAction[] {
    return this.ruleSet.getValidActions(state, playerId);
  }

  applyAction(state: GameState, action: GameAction): GameState {
    const validation = this.validateAction(state, action);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid action');
    }

    switch (action.type) {
      case 'ATTACK':
        return this.applyAttack(state, action.playerId, action.card);
      case 'DEFEND':
        return this.applyDefend(state, action.playerId, action.attackCard, action.defendCard);
      case 'ADD_CARD':
        return this.applyAddCard(state, action.playerId, action.card);
      case 'TRANSFER':
        return this.applyTransfer(state, action.playerId, action.card);
      case 'PICK_UP':
        return this.applyPickUp(state, action.playerId);
      case 'PASS':
        return this.applyPass(state, action.playerId);
      default:
        throw new Error('Unknown action type');
    }
  }

  private applyAttack(state: GameState, playerId: string, card: Card): GameState {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    const player = state.players[playerIndex];

    // Remove card from hand
    const newHand = player.hand.filter(c => !cardsEqual(c, card));
    const newPlayers = state.players.map((p, i) =>
      i === playerIndex ? { ...p, hand: newHand } : p
    );

    // Add card to undefended
    const newTable: TableState = {
      ...state.table,
      undefended: [...state.table.undefended, card],
    };

    return {
      ...state,
      players: newPlayers,
      table: newTable,
      turnPhase: 'defending',
      currentPlayerIndex: state.defenderIndex,
    };
  }

  private applyDefend(
    state: GameState,
    playerId: string,
    attackCard: Card,
    defendCard: Card
  ): GameState {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    const player = state.players[playerIndex];

    // Remove defense card from hand
    const newHand = player.hand.filter(c => !cardsEqual(c, defendCard));
    const newPlayers = state.players.map((p, i) =>
      i === playerIndex ? { ...p, hand: newHand } : p
    );

    // Move card from undefended to pairs
    const newUndefended = state.table.undefended.filter(c => !cardsEqual(c, attackCard));
    const newPair: TablePair = { attack: attackCard, defense: defendCard };
    const newTable: TableState = {
      pairs: [...state.table.pairs, newPair],
      undefended: newUndefended,
    };

    // If all defended, enter 'adding' phase for all players to add cards or pass
    // Stay in 'defending' if there are still undefended cards
    const turnPhase = newUndefended.length === 0 ? 'adding' : 'defending';
    const currentPlayerIndex = newUndefended.length === 0
      ? state.attackerIndex
      : state.defenderIndex;

    return {
      ...state,
      players: newPlayers,
      table: newTable,
      turnPhase,
      currentPlayerIndex,
    };
  }

  private applyAddCard(state: GameState, playerId: string, card: Card): GameState {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    const player = state.players[playerIndex];

    // Remove card from hand
    const newHand = player.hand.filter(c => !cardsEqual(c, card));
    const newPlayers = state.players.map((p, i) =>
      i === playerIndex ? { ...p, hand: newHand } : p
    );

    // Add card to undefended
    const newTable: TableState = {
      ...state.table,
      undefended: [...state.table.undefended, card],
    };

    return {
      ...state,
      players: newPlayers,
      table: newTable,
      turnPhase: 'defending',
      currentPlayerIndex: state.defenderIndex,
      // Reset passed players when new card added, so everyone gets another chance to add
      passedPlayers: [],
    };
  }

  private applyTransfer(state: GameState, playerId: string, card: Card): GameState {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    const player = state.players[playerIndex];

    // Remove card from hand
    const newHand = player.hand.filter(c => !cardsEqual(c, card));
    const newPlayers = state.players.map((p, i) =>
      i === playerIndex ? { ...p, hand: newHand } : p
    );

    // Add card to undefended
    const newTable: TableState = {
      ...state.table,
      undefended: [...state.table.undefended, card],
    };

    // Defender becomes attacker, next player becomes defender
    const newAttackerIndex = state.defenderIndex;
    const newDefenderIndex = getDefenderIndex(newAttackerIndex, state.players.length);

    return {
      ...state,
      players: newPlayers,
      table: newTable,
      attackerIndex: newAttackerIndex,
      defenderIndex: newDefenderIndex,
      currentPlayerIndex: newDefenderIndex,
      turnPhase: 'defending',
      passedPlayers: [],
    };
  }

  private applyPickUp(state: GameState, _playerId: string): GameState {
    const defenderPlayer = state.players[state.defenderIndex];

    // Collect all cards from table
    const tableCards: Card[] = [
      ...state.table.pairs.flatMap(p => [p.attack, p.defense!].filter(Boolean)),
      ...state.table.undefended,
    ];

    // Add to defender's hand
    const newHand = [...defenderPlayer.hand, ...tableCards];
    const newPlayers = state.players.map((p, i) =>
      i === state.defenderIndex ? { ...p, hand: newHand } : p
    );

    // End turn - draw cards, move to next attacker (skip defender)
    return this.endTurn(
      {
        ...state,
        players: newPlayers,
      },
      true // defender picked up
    );
  }

  private applyPass(state: GameState, playerId: string): GameState {
    const newPassedPlayers = [...state.passedPlayers, playerId];

    // Count non-defender players who can still act
    const nonDefenderPlayers = state.players.filter(
      (p, i) => i !== state.defenderIndex && p.hand.length > 0
    );

    // Check if all non-defenders have passed
    const allPassed = nonDefenderPlayers.every(p =>
      newPassedPlayers.includes(p.id)
    );

    if (allPassed) {
      // Successful defense - end turn
      return this.endTurn(
        { ...state, passedPlayers: newPassedPlayers },
        false // defender did not pick up
      );
    }

    return {
      ...state,
      passedPlayers: newPassedPlayers,
    };
  }

  private endTurn(state: GameState, defenderPickedUp: boolean): GameState {
    // Clear table
    const newTable: TableState = { pairs: [], undefended: [] };

    // Draw cards for all players (starting from attacker, clockwise)
    let newState = { ...state, table: newTable };
    newState = this.drawCardsForPlayers(newState);

    // Check for players who are out (empty hand and no deck)
    newState = this.checkPlayersOut(newState);

    // Move to next turn
    const skipDefender = defenderPickedUp ? 1 : 0;
    let nextAttackerIndex = getNextPlayerIndex(
      state.defenderIndex,
      state.players.length,
      skipDefender
    );

    // Skip players who are out
    let attempts = 0;
    while (
      newState.players[nextAttackerIndex].hand.length === 0 &&
      attempts < state.players.length
    ) {
      nextAttackerIndex = getNextPlayerIndex(nextAttackerIndex, state.players.length);
      attempts++;
    }

    let nextDefenderIndex = getDefenderIndex(nextAttackerIndex, newState.players.length);

    // Skip defender if they're out
    attempts = 0;
    while (
      newState.players[nextDefenderIndex].hand.length === 0 &&
      attempts < state.players.length
    ) {
      nextDefenderIndex = getNextPlayerIndex(nextDefenderIndex, state.players.length);
      attempts++;
    }

    // Check for game end
    const playersWithCards = newState.players.filter(p => p.hand.length > 0);
    if (playersWithCards.length <= 1) {
      const durak = playersWithCards[0]?.id ?? null;
      const winner = durak
        ? newState.players.find(p => p.id !== durak && p.hand.length === 0)?.id ?? null
        : null;

      return {
        ...newState,
        phase: 'finished',
        winner,
        attackerIndex: nextAttackerIndex,
        defenderIndex: nextDefenderIndex,
        currentPlayerIndex: nextAttackerIndex,
        passedPlayers: [],
        turnNumber: state.turnNumber + 1,
      };
    }

    return {
      ...newState,
      attackerIndex: nextAttackerIndex,
      defenderIndex: nextDefenderIndex,
      currentPlayerIndex: nextAttackerIndex,
      turnPhase: 'attacking',
      passedPlayers: [],
      turnNumber: state.turnNumber + 1,
    };
  }

  private drawCardsForPlayers(state: GameState): GameState {
    let deck = [...state.deck];
    const targetHandSize = state.config.initialHandSize;

    // Draw in order: attacker first, then clockwise, defender last
    const drawOrder = this.getDrawOrder(state);

    const newPlayers = [...state.players];

    for (const playerIndex of drawOrder) {
      const player = newPlayers[playerIndex];
      const cardsToDraw = Math.max(0, targetHandSize - player.hand.length);

      if (cardsToDraw > 0 && deck.length > 0) {
        const { drawn, remaining } = drawCards(deck, Math.min(cardsToDraw, deck.length));
        deck = remaining;
        newPlayers[playerIndex] = {
          ...player,
          hand: [...player.hand, ...drawn],
        };
      }
    }

    // Update trump card visibility
    const trumpCard = deck.length > 0 ? state.trumpCard : null;

    return {
      ...state,
      players: newPlayers,
      deck,
      trumpCard,
    };
  }

  private getDrawOrder(state: GameState): number[] {
    const order: number[] = [];
    const count = state.players.length;

    // Start from attacker
    let current = state.attackerIndex;
    for (let i = 0; i < count; i++) {
      if (current !== state.defenderIndex) {
        order.push(current);
      }
      current = getNextPlayerIndex(current, count);
    }

    // Defender draws last
    order.push(state.defenderIndex);

    return order;
  }

  private checkPlayersOut(state: GameState): GameState {
    // Players with no cards and deck empty are out
    // We don't remove them, just mark them (hand stays empty)
    return state;
  }

  toClientState(state: GameState, playerId: string): ClientGameState {
    const player = state.players.find(p => p.id === playerId);
    const playerIndex = state.players.findIndex(p => p.id === playerId);

    const isAttacker = playerIndex === state.attackerIndex;
    const isDefender = playerIndex === state.defenderIndex;
    
    // Determine if player can act based on current game phase
    let canAct = false;
    if (state.phase === 'playing' && player && player.hand.length > 0) {
      if (isDefender && state.table.undefended.length > 0) {
        // Defender can act when there are undefended cards
        canAct = true;
      } else if (state.turnPhase === 'attacking' && isAttacker) {
        // Only main attacker can attack
        canAct = true;
      } else if (state.turnPhase === 'defending' && !isDefender) {
        // Non-defenders can throw in cards while defender is defending
        canAct = true;
      } else if (state.turnPhase === 'adding' && !isDefender && !state.passedPlayers.includes(playerId)) {
        // Any non-defender who hasn't passed can add cards during adding phase
        canAct = true;
      }
    }

    return {
      id: state.id,
      config: state.config,
      phase: state.phase,
      turnPhase: state.turnPhase,
      players: state.players.map(toPublicPlayer),
      myHand: player?.hand ?? [],
      myPlayerId: playerId,
      deckCount: state.deck.length,
      trumpCard: state.trumpCard,
      trumpSuit: state.trumpSuit,
      table: state.table,
      attackerIndex: state.attackerIndex,
      defenderIndex: state.defenderIndex,
      currentPlayerIndex: state.currentPlayerIndex,
      passedPlayers: state.passedPlayers,
      winner: state.winner,
      turnNumber: state.turnNumber,
      canAct,
    };
  }
}

export const gameEngine = new GameEngine();
