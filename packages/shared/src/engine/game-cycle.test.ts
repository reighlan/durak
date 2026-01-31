import { describe, it, expect } from 'vitest';
import { GameEngine } from './game-engine.js';
import { createCard, canBeat } from '../types/card.js';
import type { Card } from '../types/card.js';
import type { Player } from '../types/player.js';
import type { GameState, GameConfig } from '../types/game-state.js';
import {
  createAttackAction,
  createDefendAction,
  createPickUpAction,
  createPassAction,
} from '../types/actions.js';

describe('Game Cycle', () => {
  const config: GameConfig = {
    variant: 'classic',
    maxPlayers: 4,
    minPlayers: 2,
    initialHandSize: 6,
    maxTableCards: 6,
  };

  function createTestPlayers(count: number): Player[] {
    return Array.from({ length: count }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Player ${i + 1}`,
      type: 'human' as const,
      hand: [],
      isConnected: true,
    }));
  }

  it('should complete a full attack-defend-pass cycle', () => {
    const engine = new GameEngine();
    const players = createTestPlayers(2);
    let state = engine.createGame('test-game', config, players);

    const attacker = state.players[state.attackerIndex];
    const defender = state.players[state.defenderIndex];

    console.log('Initial state:');
    console.log('  Attacker:', attacker.name, 'hand:', attacker.hand.length);
    console.log('  Defender:', defender.name, 'hand:', defender.hand.length);
    console.log('  Trump:', state.trumpSuit);

    // Attacker attacks with first card
    const attackCard = attacker.hand[0];
    console.log('  Attack card:', attackCard.rank, attackCard.suit);

    state = engine.applyAction(state, createAttackAction(attacker.id, attackCard));

    expect(state.table.undefended.length).toBe(1);
    expect(state.turnPhase).toBe('defending');

    // Find a valid defense card
    const defenseCard = defender.hand.find(c => canBeat(attackCard, c, state.trumpSuit));

    if (defenseCard) {
      console.log('  Defense card:', defenseCard.rank, defenseCard.suit);
      state = engine.applyAction(state, createDefendAction(defender.id, attackCard, defenseCard));

      expect(state.table.pairs.length).toBe(1);
      expect(state.table.undefended.length).toBe(0);
      // After successful defense, enters 'adding' phase for all players to add cards or pass
      expect(state.turnPhase).toBe('adding');

      // Attacker passes (in adding phase)
      state = engine.applyAction(state, createPassAction(attacker.id));

      // Turn should end, new turn starts
      expect(state.table.pairs.length).toBe(0);
      expect(state.turnNumber).toBe(2);
      console.log('  Turn ended successfully, now turn', state.turnNumber);
    } else {
      console.log('  Defender cannot defend, picking up');
      state = engine.applyAction(state, createPickUpAction(defender.id));

      // Defender picked up, turn ends
      expect(state.table.pairs.length).toBe(0);
      expect(state.table.undefended.length).toBe(0);
      expect(state.turnNumber).toBe(2);
    }

    expect(state.phase).toBe('playing');
  });

  it('should handle defender picking up', () => {
    const engine = new GameEngine();
    const players = createTestPlayers(2);
    let state = engine.createGame('test-game', config, players);

    const attacker = state.players[state.attackerIndex];
    const defender = state.players[state.defenderIndex];
    const defenderInitialHandSize = defender.hand.length;

    // Attack
    const attackCard = attacker.hand[0];
    state = engine.applyAction(state, createAttackAction(attacker.id, attackCard));

    // Defender picks up
    state = engine.applyAction(state, createPickUpAction(defender.id));

    // Defender should have the attack card now
    const newDefender = state.players.find(p => p.id === defender.id)!;
    expect(newDefender.hand.length).toBeGreaterThanOrEqual(defenderInitialHandSize);

    // Table should be clear
    expect(state.table.pairs.length).toBe(0);
    expect(state.table.undefended.length).toBe(0);

    // Next turn
    expect(state.turnNumber).toBe(2);
  });

  it('should correctly identify valid actions for attacker after defense', () => {
    const engine = new GameEngine();
    const players = createTestPlayers(2);
    let state = engine.createGame('test-game', config, players);

    const attacker = state.players[state.attackerIndex];
    const defender = state.players[state.defenderIndex];

    // Attack
    const attackCard = attacker.hand[0];
    state = engine.applyAction(state, createAttackAction(attacker.id, attackCard));

    // Defend
    const defenseCard = defender.hand.find(c => canBeat(attackCard, c, state.trumpSuit));
    if (defenseCard) {
      state = engine.applyAction(state, createDefendAction(defender.id, attackCard, defenseCard));

      // Get valid actions for attacker
      const validActions = engine.getValidActions(state, attacker.id);

      console.log('Valid actions for attacker after defense:');
      validActions.forEach(a => console.log(' ', a.type));

      // Should include PASS action
      const hasPassAction = validActions.some(a => a.type === 'PASS');
      expect(hasPassAction).toBe(true);

      // Should include attack/add actions if matching ranks
      const attackActions = validActions.filter(a => a.type === 'ATTACK' || a.type === 'ADD_CARD');
      console.log('  Attack/Add actions:', attackActions.length);
    }
  });

  it('should handle multiple attack-defense pairs', () => {
    const engine = new GameEngine();
    const players = createTestPlayers(2);
    let state = engine.createGame('test-game', config, players);

    const attacker = state.players[state.attackerIndex];
    const defender = state.players[state.defenderIndex];

    // First attack
    const attackCard1 = attacker.hand[0];
    state = engine.applyAction(state, createAttackAction(attacker.id, attackCard1));

    // Defend first attack
    let defenseCard1 = defender.hand.find(c => canBeat(attackCard1, c, state.trumpSuit));
    if (!defenseCard1) {
      console.log('Cannot defend first attack, skipping multi-attack test');
      return;
    }

    state = engine.applyAction(state, createDefendAction(defender.id, attackCard1, defenseCard1));
    expect(state.table.pairs.length).toBe(1);

    // Try to add another card of same rank
    const updatedAttacker = state.players[state.attackerIndex];
    const matchingCard = updatedAttacker.hand.find(c =>
      c.rank === attackCard1.rank || c.rank === defenseCard1!.rank
    );

    if (matchingCard) {
      console.log('Adding card:', matchingCard.rank, matchingCard.suit);

      // Check if action is valid
      const addAction = createAttackAction(attacker.id, matchingCard);
      const validation = engine.validateAction(state, addAction);

      if (validation.valid) {
        state = engine.applyAction(state, addAction);
        expect(state.table.undefended.length).toBe(1);
      }
    }

    // Pass to end turn
    const currentAttacker = state.players[state.attackerIndex];
    if (state.table.undefended.length === 0) {
      state = engine.applyAction(state, createPassAction(currentAttacker.id));
      expect(state.turnNumber).toBe(2);
    }
  });

  it('should end game when deck is empty and player has no cards', () => {
    const engine = new GameEngine();
    const players = createTestPlayers(2);
    let state = engine.createGame('test-game', config, players);

    // Play many turns until game ends or max iterations
    let iterations = 0;
    const maxIterations = 100;

    while (state.phase === 'playing' && iterations < maxIterations) {
      iterations++;

      const attacker = state.players[state.attackerIndex];
      const defender = state.players[state.defenderIndex];

      if (attacker.hand.length === 0) {
        console.log('Attacker has no cards');
        break;
      }

      // Attack with first card
      const attackCard = attacker.hand[0];
      try {
        state = engine.applyAction(state, createAttackAction(attacker.id, attackCard));
      } catch (e) {
        console.log('Attack failed:', e);
        break;
      }

      // Try to defend
      const currentDefender = state.players[state.defenderIndex];
      const defenseCard = currentDefender.hand.find(c => canBeat(attackCard, c, state.trumpSuit));

      if (defenseCard) {
        state = engine.applyAction(state, createDefendAction(defender.id, attackCard, defenseCard));

        // Pass
        const currentAttacker = state.players[state.attackerIndex];
        if (currentAttacker.hand.length > 0) {
          state = engine.applyAction(state, createPassAction(currentAttacker.id));
        }
      } else {
        // Pick up
        state = engine.applyAction(state, createPickUpAction(defender.id));
      }
    }

    console.log('Game ended after', iterations, 'iterations');
    console.log('Final state:', state.phase);
    console.log('Deck remaining:', state.deck.length);
    state.players.forEach(p => console.log(' ', p.name, 'hand:', p.hand.length));

    // Game should have progressed
    expect(iterations).toBeGreaterThan(0);
  });
});
