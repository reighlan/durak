import { describe, it, expect, beforeEach } from 'vitest';
import { GameEngine } from './game-engine.js';
import { createCard, canBeat, cardsEqual } from '../types/card.js';
import type { Card, Suit } from '../types/card.js';
import type { Player } from '../types/player.js';
import type { GameState, GameConfig, DEFAULT_CONFIG } from '../types/game-state.js';
import {
  createAttackAction,
  createDefendAction,
  createPickUpAction,
  createPassAction,
} from '../types/actions.js';

describe('Card Functions', () => {
  it('should create a card correctly', () => {
    const card = createCard('hearts', 'A');
    expect(card.suit).toBe('hearts');
    expect(card.rank).toBe('A');
    expect(card.id).toBe('A-hearts');
  });

  it('should compare cards for equality', () => {
    const card1 = createCard('spades', 'K');
    const card2 = createCard('spades', 'K');
    const card3 = createCard('spades', 'Q');

    expect(cardsEqual(card1, card2)).toBe(true);
    expect(cardsEqual(card1, card3)).toBe(false);
  });

  describe('canBeat', () => {
    const trumpSuit: Suit = 'hearts';

    it('should allow higher rank of same suit to beat', () => {
      const attack = createCard('spades', '7');
      const defend = createCard('spades', '8');
      expect(canBeat(attack, defend, trumpSuit)).toBe(true);
    });

    it('should not allow lower rank of same suit to beat', () => {
      const attack = createCard('spades', '8');
      const defend = createCard('spades', '7');
      expect(canBeat(attack, defend, trumpSuit)).toBe(false);
    });

    it('should allow trump to beat non-trump', () => {
      const attack = createCard('spades', 'A');
      const defend = createCard('hearts', '6'); // lowest trump
      expect(canBeat(attack, defend, trumpSuit)).toBe(true);
    });

    it('should not allow non-trump to beat trump', () => {
      const attack = createCard('hearts', '6');
      const defend = createCard('spades', 'A');
      expect(canBeat(attack, defend, trumpSuit)).toBe(false);
    });

    it('should not allow different non-trump suits to beat', () => {
      const attack = createCard('spades', '6');
      const defend = createCard('clubs', 'A');
      expect(canBeat(attack, defend, trumpSuit)).toBe(false);
    });

    it('should allow higher trump to beat lower trump', () => {
      const attack = createCard('hearts', '7');
      const defend = createCard('hearts', '8');
      expect(canBeat(attack, defend, trumpSuit)).toBe(true);
    });
  });
});

describe('GameEngine', () => {
  let engine: GameEngine;
  let config: GameConfig;
  let players: Player[];

  beforeEach(() => {
    engine = new GameEngine();
    config = {
      variant: 'classic',
      maxPlayers: 6,
      minPlayers: 2,
      initialHandSize: 6,
      maxTableCards: 6,
    };
    players = [
      { id: 'p1', name: 'Player 1', type: 'human', hand: [], isConnected: true },
      { id: 'p2', name: 'Player 2', type: 'human', hand: [], isConnected: true },
    ];
  });

  describe('createGame', () => {
    it('should create a valid game state', () => {
      const state = engine.createGame('game1', config, players);

      expect(state.id).toBe('game1');
      expect(state.phase).toBe('playing');
      expect(state.players).toHaveLength(2);
      expect(state.players[0].hand).toHaveLength(6);
      expect(state.players[1].hand).toHaveLength(6);
      expect(state.deck.length).toBe(36 - 12); // 36 total - 12 dealt
      expect(state.trumpCard).toBeDefined();
      expect(state.trumpSuit).toBe(state.trumpCard!.suit);
    });

    it('should throw for invalid player count', () => {
      expect(() => engine.createGame('game1', config, [])).toThrow();
      expect(() => engine.createGame('game1', config, [players[0]])).toThrow();
    });
  });

  describe('Attack validation', () => {
    let state: GameState;

    beforeEach(() => {
      state = engine.createGame('game1', config, players);
    });

    it('should allow attacker to play any card on empty table', () => {
      const attacker = state.players[state.attackerIndex];
      const card = attacker.hand[0];
      const action = createAttackAction(attacker.id, card);

      const result = engine.validateAction(state, action);
      expect(result.valid).toBe(true);
    });

    it('should not allow non-attacker to attack', () => {
      const nonAttacker = state.players[state.defenderIndex];
      const card = nonAttacker.hand[0];
      const action = createAttackAction(nonAttacker.id, card);

      const result = engine.validateAction(state, action);
      expect(result.valid).toBe(false);
    });

    it('should not allow attacking with card not in hand', () => {
      const attacker = state.players[state.attackerIndex];
      const fakeCard = createCard('diamonds', 'A');
      const action = createAttackAction(attacker.id, fakeCard);

      // Only fails if attacker doesn't have this specific card
      const hasCard = attacker.hand.some(c => cardsEqual(c, fakeCard));
      if (!hasCard) {
        const result = engine.validateAction(state, action);
        expect(result.valid).toBe(false);
      }
    });
  });

  describe('Defend validation', () => {
    let state: GameState;

    beforeEach(() => {
      // Create game and make an attack
      state = engine.createGame('game1', config, players);
      const attacker = state.players[state.attackerIndex];
      const attackCard = attacker.hand[0];
      state = engine.applyAction(state, createAttackAction(attacker.id, attackCard));
    });

    it('should allow defender to defend with valid card', () => {
      const defender = state.players[state.defenderIndex];
      const attackCard = state.table.undefended[0];

      // Find a valid defense card
      const validDefense = defender.hand.find(c =>
        canBeat(attackCard, c, state.trumpSuit)
      );

      if (validDefense) {
        const action = createDefendAction(defender.id, attackCard, validDefense);
        const result = engine.validateAction(state, action);
        expect(result.valid).toBe(true);
      }
    });

    it('should not allow non-defender to defend', () => {
      const attacker = state.players[state.attackerIndex];
      const attackCard = state.table.undefended[0];
      const card = attacker.hand[0];
      const action = createDefendAction(attacker.id, attackCard, card);

      const result = engine.validateAction(state, action);
      expect(result.valid).toBe(false);
    });
  });

  describe('Game flow', () => {
    it('should allow pick up action', () => {
      let state = engine.createGame('game1', config, players);
      const attacker = state.players[state.attackerIndex];
      const attackCard = attacker.hand[0];

      // Attack
      state = engine.applyAction(state, createAttackAction(attacker.id, attackCard));

      // Defender picks up
      const defender = state.players[state.defenderIndex];
      const result = engine.validateAction(state, createPickUpAction(defender.id));
      expect(result.valid).toBe(true);

      state = engine.applyAction(state, createPickUpAction(defender.id));

      // Defender should have the attack card in their hand
      const newDefender = state.players.find(p => p.id === defender.id)!;
      expect(newDefender.hand.some(c => cardsEqual(c, attackCard))).toBe(true);
    });

    it('should allow pass action when all defended', () => {
      let state = engine.createGame('game1', config, players);
      const attackerIndex = state.attackerIndex;
      const defenderIndex = state.defenderIndex;

      const attacker = state.players[attackerIndex];
      const defender = state.players[defenderIndex];

      const attackCard = attacker.hand[0];

      // Attack
      state = engine.applyAction(state, createAttackAction(attacker.id, attackCard));

      // Find valid defense
      const validDefense = defender.hand.find(c =>
        canBeat(attackCard, c, state.trumpSuit)
      );

      if (validDefense) {
        // Defend
        state = engine.applyAction(
          state,
          createDefendAction(defender.id, attackCard, validDefense)
        );

        // Now attacker can pass
        const passResult = engine.validateAction(state, createPassAction(attacker.id));
        expect(passResult.valid).toBe(true);
      }
    });
  });

  describe('Client state conversion', () => {
    it('should hide other players hands', () => {
      const state = engine.createGame('game1', config, players);
      const clientState = engine.toClientState(state, 'p1');

      expect(clientState.myHand.length).toBe(6);
      expect(clientState.myPlayerId).toBe('p1');
      expect(clientState.players[0].cardCount).toBe(6);
      expect(clientState.players[1].cardCount).toBe(6);
      // Players array should not have hand property
      expect((clientState.players[0] as any).hand).toBeUndefined();
    });
  });
});
