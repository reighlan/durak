import { describe, it, expect } from 'vitest';
import { GameEngine } from './game-engine.js';
import { createCard } from '../types/card.js';
import type { Card, Suit } from '../types/card.js';
import type { Player } from '../types/player.js';
import type { GameState, GameConfig, TableState } from '../types/game-state.js';
import {
  createAttackAction,
  createDefendAction,
  createPickUpAction,
  createPassAction,
  createAddCardAction,
} from '../types/actions.js';

// ============================================================
// Helper: Build a deterministic GameState for testing
// ============================================================

const DEFAULT_CONFIG: GameConfig = {
  variant: 'classic',
  maxPlayers: 6,
  minPlayers: 2,
  initialHandSize: 6,
  maxTableCards: 6,
};

function makePlayer(id: string, hand: Card[]): Player {
  return {
    id,
    name: id,
    type: 'human',
    hand,
    isConnected: true,
  };
}

function makeState(overrides: Partial<GameState> & { players: Player[] }): GameState {
  const players = overrides.players;
  return {
    id: 'test',
    config: overrides.config ?? DEFAULT_CONFIG,
    phase: overrides.phase ?? 'playing',
    turnPhase: overrides.turnPhase ?? 'attacking',
    players,
    deck: overrides.deck ?? [],
    trumpCard: overrides.trumpCard ?? null,
    trumpSuit: overrides.trumpSuit ?? 'hearts',
    table: overrides.table ?? { pairs: [], undefended: [] },
    attackerIndex: overrides.attackerIndex ?? 0,
    defenderIndex: overrides.defenderIndex ?? 1,
    currentPlayerIndex: overrides.currentPlayerIndex ?? 0,
    passedPlayers: overrides.passedPlayers ?? [],
    winner: overrides.winner ?? null,
    turnNumber: overrides.turnNumber ?? 1,
  };
}

// Shorthand for creating cards
const c = (rank: Card['rank'], suit: Suit): Card => createCard(suit, rank);

// ============================================================
// Tests
// ============================================================

describe('Game Scenarios – Deterministic', () => {
  const engine = new GameEngine();

  // -------------------------------------------------------
  // 1. Basic attack
  // -------------------------------------------------------
  describe('Attack', () => {
    it('attacker can play any card on empty table', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('6', 'spades'), c('7', 'hearts')]),
          makePlayer('p2', [c('8', 'clubs'), c('9', 'diamonds')]),
        ],
      });
      const next = engine.applyAction(state, createAttackAction('p1', c('6', 'spades')));

      expect(next.table.undefended).toHaveLength(1);
      expect(next.table.undefended[0].rank).toBe('6');
      expect(next.turnPhase).toBe('defending');
      expect(next.currentPlayerIndex).toBe(1); // defender
      // Card removed from attacker hand
      const attacker = next.players[0];
      expect(attacker.hand).toHaveLength(1);
    });

    it('attacker must play matching rank on non-empty table', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades'), c('8', 'clubs')]),
          makePlayer('p2', [c('Q', 'hearts'), c('K', 'hearts')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'hearts'), defense: c('8', 'hearts') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      // 7 matches table rank – valid as ADD_CARD (since attacker is non-defender during adding)
      const result7 = engine.validateAction(state, createAddCardAction('p1', c('7', 'spades')));
      expect(result7.valid).toBe(true);

      // 8 matches defense rank – also valid
      const result8 = engine.validateAction(state, createAddCardAction('p1', c('8', 'clubs')));
      expect(result8.valid).toBe(true);
    });

    it('rejects attack from non-attacker', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('6', 'spades')]),
          makePlayer('p2', [c('8', 'clubs')]),
        ],
      });
      const result = engine.validateAction(state, createAttackAction('p2', c('8', 'clubs')));
      expect(result.valid).toBe(false);
    });

    it('rejects attack with card not in hand', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('6', 'spades')]),
          makePlayer('p2', [c('8', 'clubs')]),
        ],
      });
      const result = engine.validateAction(state, createAttackAction('p1', c('A', 'hearts')));
      expect(result.valid).toBe(false);
    });

    it('rejects attack when max table cards reached', () => {
      // Defender has only 1 card, so max = min(6, 1) = 1
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades'), c('7', 'hearts')]),
          makePlayer('p2', [c('Q', 'clubs')]),
        ],
        table: { pairs: [], undefended: [c('7', 'clubs')] },
        turnPhase: 'defending',
      });
      // Already 1 card on table, defender has 1 card => max 1
      const result = engine.validateAction(state, createAttackAction('p1', c('7', 'spades')));
      expect(result.valid).toBe(false);
    });
  });

  // -------------------------------------------------------
  // 2. Defense
  // -------------------------------------------------------
  describe('Defend', () => {
    it('defender can beat with higher same-suit card', () => {
      const attackCard = c('7', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', [c('6', 'clubs')]),
          makePlayer('p2', [c('9', 'spades'), c('K', 'diamonds')]),
        ],
        table: { pairs: [], undefended: [attackCard] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const next = engine.applyAction(
        state,
        createDefendAction('p2', attackCard, c('9', 'spades'))
      );

      expect(next.table.pairs).toHaveLength(1);
      expect(next.table.undefended).toHaveLength(0);
      expect(next.turnPhase).toBe('adding'); // all defended → adding phase
      expect(next.players[1].hand).toHaveLength(1);
    });

    it('defender can beat with trump against non-trump', () => {
      const attackCard = c('A', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', []),
          makePlayer('p2', [c('6', 'hearts')]), // hearts is trump
        ],
        trumpSuit: 'hearts',
        table: { pairs: [], undefended: [attackCard] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const result = engine.validateAction(
        state,
        createDefendAction('p2', attackCard, c('6', 'hearts'))
      );
      expect(result.valid).toBe(true);
    });

    it('rejects defense with lower same-suit card', () => {
      const attackCard = c('9', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', []),
          makePlayer('p2', [c('7', 'spades')]),
        ],
        table: { pairs: [], undefended: [attackCard] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const result = engine.validateAction(
        state,
        createDefendAction('p2', attackCard, c('7', 'spades'))
      );
      expect(result.valid).toBe(false);
    });

    it('rejects defense with different non-trump suit', () => {
      const attackCard = c('7', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', []),
          makePlayer('p2', [c('A', 'clubs')]),
        ],
        trumpSuit: 'hearts',
        table: { pairs: [], undefended: [attackCard] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const result = engine.validateAction(
        state,
        createDefendAction('p2', attackCard, c('A', 'clubs'))
      );
      expect(result.valid).toBe(false);
    });

    it('defending all cards transitions to adding phase', () => {
      const atk1 = c('6', 'spades');
      const atk2 = c('6', 'clubs');
      const state = makeState({
        players: [
          makePlayer('p1', []),
          makePlayer('p2', [c('7', 'spades'), c('7', 'clubs')]),
        ],
        table: {
          pairs: [{ attack: atk1, defense: c('7', 'spades') }],
          undefended: [atk2],
        },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const next = engine.applyAction(
        state,
        createDefendAction('p2', atk2, c('7', 'clubs'))
      );

      expect(next.turnPhase).toBe('adding');
      expect(next.table.undefended).toHaveLength(0);
      expect(next.table.pairs).toHaveLength(2);
    });

    it('defending one of multiple undefended stays in defending', () => {
      const atk1 = c('6', 'spades');
      const atk2 = c('6', 'clubs');
      const state = makeState({
        players: [
          makePlayer('p1', []),
          makePlayer('p2', [c('7', 'spades'), c('7', 'clubs')]),
        ],
        table: { pairs: [], undefended: [atk1, atk2] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const next = engine.applyAction(
        state,
        createDefendAction('p2', atk1, c('7', 'spades'))
      );

      expect(next.turnPhase).toBe('defending');
      expect(next.table.undefended).toHaveLength(1);
      expect(next.table.pairs).toHaveLength(1);
    });

    it('rejects defend from non-defender', () => {
      const attackCard = c('7', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', [c('9', 'spades')]),
          makePlayer('p2', [c('K', 'hearts')]),
        ],
        table: { pairs: [], undefended: [attackCard] },
        turnPhase: 'defending',
      });
      const result = engine.validateAction(
        state,
        createDefendAction('p1', attackCard, c('9', 'spades'))
      );
      expect(result.valid).toBe(false);
    });
  });

  // -------------------------------------------------------
  // 3. Pick up
  // -------------------------------------------------------
  describe('Pick up', () => {
    it('defender picks up all table cards', () => {
      const atk1 = c('7', 'spades');
      const atk2 = c('8', 'clubs');
      const def1 = c('9', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', [c('A', 'hearts')]),
          makePlayer('p2', [c('6', 'diamonds')]),
        ],
        table: {
          pairs: [{ attack: atk1, defense: def1 }],
          undefended: [atk2],
        },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const next = engine.applyAction(state, createPickUpAction('p2'));

      // Table cleared
      expect(next.table.pairs).toHaveLength(0);
      expect(next.table.undefended).toHaveLength(0);
      // Defender got the cards (original 1 + 3 from table = 4)
      const defender = next.players.find(p => p.id === 'p2')!;
      expect(defender.hand).toHaveLength(4); // 6d + 7s + 9s + 8c
      // New turn started
      expect(next.turnNumber).toBe(2);
      expect(next.turnPhase).toBe('attacking');
      expect(next.passedPlayers).toHaveLength(0);
    });

    it('rejects pick up from non-defender', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', [c('8', 'clubs')]),
        ],
        table: { pairs: [], undefended: [c('6', 'hearts')] },
        turnPhase: 'defending',
      });
      const result = engine.validateAction(state, createPickUpAction('p1'));
      expect(result.valid).toBe(false);
    });

    it('rejects pick up with empty table', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', [c('8', 'clubs')]),
        ],
      });
      const result = engine.validateAction(state, createPickUpAction('p2'));
      expect(result.valid).toBe(false);
    });

    it('after pick up, defender is skipped for next attacker', () => {
      // 3 players: p1 attacks, p2 defends, p3 is third
      // After p2 picks up, next attacker should be p3 (skips p2)
      const state = makeState({
        players: [
          makePlayer('p1', [c('A', 'hearts')]),
          makePlayer('p2', [c('6', 'diamonds')]),
          makePlayer('p3', [c('K', 'clubs')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
        table: { pairs: [], undefended: [c('7', 'spades')] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const next = engine.applyAction(state, createPickUpAction('p2'));

      // After defender picks up, next attacker skips the defender
      // defenderIndex=1, skip 1 → nextAttacker = (1+1)%3 = 2 → p3
      expect(next.attackerIndex).toBe(2);
      // Defender is next after attacker → (2+1)%3 = 0 → p1
      expect(next.defenderIndex).toBe(0);
    });
  });

  // -------------------------------------------------------
  // 4. Pass & adding phase
  // -------------------------------------------------------
  describe('Pass / Adding phase', () => {
    it('2-player: attacker pass ends turn after successful defense', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
        currentPlayerIndex: 0,
      });

      const next = engine.applyAction(state, createPassAction('p1'));

      // Turn ends: table cleared, new turn
      expect(next.table.pairs).toHaveLength(0);
      expect(next.turnNumber).toBe(2);
      expect(next.turnPhase).toBe('attacking');
      expect(next.passedPlayers).toHaveLength(0);
    });

    it('3-player: turn ends only when ALL non-defenders pass', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
          makePlayer('p3', [c('J', 'spades')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
        currentPlayerIndex: 0,
      });

      // p1 passes
      const afterP1Pass = engine.applyAction(state, createPassAction('p1'));
      // Turn should NOT end yet – p3 hasn't passed
      expect(afterP1Pass.turnNumber).toBe(1);
      expect(afterP1Pass.passedPlayers).toContain('p1');
      expect(afterP1Pass.turnPhase).toBe('adding');

      // p3 passes → all non-defenders passed → turn ends
      const afterP3Pass = engine.applyAction(afterP1Pass, createPassAction('p3'));
      expect(afterP3Pass.turnNumber).toBe(2);
      expect(afterP3Pass.turnPhase).toBe('attacking');
      expect(afterP3Pass.table.pairs).toHaveLength(0);
    });

    it('defender cannot pass', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      const result = engine.validateAction(state, createPassAction('p2'));
      expect(result.valid).toBe(false);
    });

    it('cannot pass when not in adding phase', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
        ],
        turnPhase: 'attacking',
      });

      const result = engine.validateAction(state, createPassAction('p1'));
      expect(result.valid).toBe(false);
    });

    it('player who already passed cannot pass again', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
          makePlayer('p3', [c('J', 'spades')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
        passedPlayers: ['p1'],
      });

      const result = engine.validateAction(state, createPassAction('p1'));
      expect(result.valid).toBe(false);
    });
  });

  // -------------------------------------------------------
  // 5. ADD_CARD
  // -------------------------------------------------------
  describe('Add card', () => {
    it('non-defender can add card with matching rank during adding phase', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds'), c('K', 'diamonds')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      const result = engine.validateAction(
        state,
        createAddCardAction('p1', c('7', 'clubs'))
      );
      expect(result.valid).toBe(true);

      const next = engine.applyAction(
        state,
        createAddCardAction('p1', c('7', 'clubs'))
      );

      // Card added to undefended, back to defending
      expect(next.table.undefended).toHaveLength(1);
      expect(next.turnPhase).toBe('defending');
      expect(next.currentPlayerIndex).toBe(1); // defender
      // passedPlayers reset when new card added
      expect(next.passedPlayers).toHaveLength(0);
    });

    it('defender cannot add cards', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('7', 'clubs')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      const result = engine.validateAction(
        state,
        createAddCardAction('p2', c('7', 'clubs'))
      );
      expect(result.valid).toBe(false);
    });

    it('cannot add card with non-matching rank', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('A', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      const result = engine.validateAction(
        state,
        createAddCardAction('p1', c('A', 'clubs'))
      );
      expect(result.valid).toBe(false);
    });

    it('cannot add card to empty table', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
        ],
        turnPhase: 'adding',
      });

      const result = engine.validateAction(
        state,
        createAddCardAction('p1', c('7', 'clubs'))
      );
      expect(result.valid).toBe(false);
    });

    it('player who passed during adding phase cannot add cards', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
          makePlayer('p3', [c('8', 'hearts')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
        passedPlayers: ['p1'],
      });

      const result = engine.validateAction(
        state,
        createAddCardAction('p1', c('7', 'clubs'))
      );
      expect(result.valid).toBe(false);
    });

    it('adding card respects max table cards based on defender hand', () => {
      // Defender has 1 card + 0 undefended = max 1 total, already 1 pair on table
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      // 1 pair on table = 1 attack card. Defender has 1 card + 0 undefended = max 1. Already at limit.
      const result = engine.validateAction(
        state,
        createAddCardAction('p1', c('7', 'clubs'))
      );
      expect(result.valid).toBe(false);
    });
  });

  // -------------------------------------------------------
  // 6. Full turn cycles (2-player)
  // -------------------------------------------------------
  describe('Full turn cycle – 2 players', () => {
    it('attack → defend → pass = successful defense, turn ends', () => {
      const attackCard = c('7', 'spades');
      const defendCard = c('9', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', [attackCard, c('K', 'clubs')]),
          makePlayer('p2', [defendCard, c('Q', 'diamonds')]),
        ],
      });

      // 1. Attack
      let s = engine.applyAction(state, createAttackAction('p1', attackCard));
      expect(s.turnPhase).toBe('defending');
      expect(s.table.undefended).toHaveLength(1);

      // 2. Defend
      s = engine.applyAction(s, createDefendAction('p2', attackCard, defendCard));
      expect(s.turnPhase).toBe('adding');
      expect(s.table.pairs).toHaveLength(1);
      expect(s.table.undefended).toHaveLength(0);

      // 3. Attacker passes
      s = engine.applyAction(s, createPassAction('p1'));
      expect(s.turnNumber).toBe(2);
      expect(s.turnPhase).toBe('attacking');
      expect(s.table.pairs).toHaveLength(0);

      // After successful defense, defender becomes next attacker
      // Old defender was p2 (index 1). Next attacker = (defenderIndex + 0) % 2
      // defenderPickedUp=false → skip=0 → nextAttacker = getNextPlayerIndex(defenderIndex=1, 2, 0) which is (1+0)%2 = 1
      // Wait, the code does: getNextPlayerIndex(state.defenderIndex, ..., skipDefender=0)
      // That means nextAttacker = (1+0)%2 = 1, but that would be the same player (p2).
      // Let me check endTurn: skip = defenderPickedUp ? 1 : 0; nextAttacker = getNextPlayerIndex(defenderIndex, count, skip)
      // skip=0: (1+0)%2 = 1 → p2 is next attacker (was defender, now attacks)
      // But wait... getNextPlayerIndex(1, 2, 0) = (1+0)%2 = 1. So p2 attacks. That's wrong.
      // In standard Durak: after successful defense, the defender attacks next.
      // Actually no: getNextPlayerIndex defaults skip=1. Let me check.
      // Oh wait: getNextPlayerIndex(currentIndex, playerCount, skip=1) = (currentIndex + skip) % count
      // With skip=0: (1 + 0) % 2 = 1 → p2
      // Hmm, that means the "next attacker" is p2 (old defender). Actually that IS correct for Durak!
      // After successful defense, the old defender becomes the new attacker.
      expect(s.attackerIndex).toBe(1); // p2 is now attacker
      expect(s.defenderIndex).toBe(0); // p1 is now defender
    });

    it('attack → pick up = defender takes cards, gets skipped', () => {
      const attackCard = c('A', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', [attackCard, c('K', 'clubs')]),
          makePlayer('p2', [c('6', 'diamonds'), c('7', 'diamonds')]),
        ],
      });

      let s = engine.applyAction(state, createAttackAction('p1', attackCard));
      s = engine.applyAction(s, createPickUpAction('p2'));

      expect(s.turnNumber).toBe(2);
      expect(s.table.pairs).toHaveLength(0);
      expect(s.table.undefended).toHaveLength(0);

      // Defender picked up: skip=1 → nextAttacker = (1+1)%2 = 0 → p1
      // In 2-player game, attacker stays the same when defender picks up
      expect(s.attackerIndex).toBe(0);
      expect(s.defenderIndex).toBe(1);

      // Defender should have original 2 cards + picked up 1 = 3
      expect(s.players[1].hand).toHaveLength(3);
    });

    it('attack → defend → add card → defend again → pass = turn ends', () => {
      const atk1 = c('7', 'spades');
      const def1 = c('8', 'spades');
      const addCard = c('8', 'clubs'); // matches defense rank
      const def2 = c('9', 'clubs');

      const state = makeState({
        players: [
          makePlayer('p1', [atk1, addCard, c('K', 'hearts')]),
          makePlayer('p2', [def1, def2, c('Q', 'diamonds')]),
        ],
      });

      // 1. Attack with 7s
      let s = engine.applyAction(state, createAttackAction('p1', atk1));
      expect(s.turnPhase).toBe('defending');

      // 2. Defend with 8s
      s = engine.applyAction(s, createDefendAction('p2', atk1, def1));
      expect(s.turnPhase).toBe('adding');

      // 3. Attacker adds 8c (matches rank 8 on table)
      s = engine.applyAction(s, createAddCardAction('p1', addCard));
      expect(s.turnPhase).toBe('defending');
      expect(s.table.undefended).toHaveLength(1);

      // 4. Defender defends 8c with 9c
      s = engine.applyAction(s, createDefendAction('p2', addCard, def2));
      expect(s.turnPhase).toBe('adding');

      // 5. Attacker passes
      s = engine.applyAction(s, createPassAction('p1'));
      expect(s.turnNumber).toBe(2);
      expect(s.table.pairs).toHaveLength(0);
    });

    it('attack → defend → add card → defender picks up', () => {
      const atk1 = c('7', 'spades');
      const def1 = c('8', 'spades');
      const addCard = c('8', 'clubs');

      const state = makeState({
        players: [
          makePlayer('p1', [atk1, addCard]),
          makePlayer('p2', [def1, c('6', 'diamonds'), c('9', 'diamonds')]), // can't defend 8c
        ],
        trumpSuit: 'hearts', // no trump in hand
      });

      let s = engine.applyAction(state, createAttackAction('p1', atk1));
      s = engine.applyAction(s, createDefendAction('p2', atk1, def1));
      expect(s.turnPhase).toBe('adding');

      s = engine.applyAction(s, createAddCardAction('p1', addCard));
      expect(s.turnPhase).toBe('defending');
      expect(s.table.undefended).toHaveLength(1);

      // Defender can't defend, picks up
      s = engine.applyAction(s, createPickUpAction('p2'));
      expect(s.turnNumber).toBe(2);
      // Defender picked up: 6d + 9d + 7s(pair atk) + 8s(pair def) + 8c(undefended) = 5 cards
      expect(s.players.find(p => p.id === 'p2')!.hand).toHaveLength(5);
    });
  });

  // -------------------------------------------------------
  // 7. Full turn cycles (3+ players)
  // -------------------------------------------------------
  describe('Full turn cycle – 3 players', () => {
    it('non-attacker can add cards during adding phase', () => {
      const atk1 = c('7', 'spades');
      const def1 = c('8', 'spades');

      const state = makeState({
        players: [
          makePlayer('p1', [atk1]),
          makePlayer('p2', [def1, c('Q', 'diamonds'), c('K', 'diamonds')]),
          makePlayer('p3', [c('7', 'clubs'), c('A', 'hearts')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
      });

      // p1 attacks
      let s = engine.applyAction(state, createAttackAction('p1', atk1));

      // p2 defends
      s = engine.applyAction(s, createDefendAction('p2', atk1, def1));
      expect(s.turnPhase).toBe('adding');

      // p3 adds a 7c (matches 7 from table)
      const addResult = engine.validateAction(
        s,
        createAddCardAction('p3', c('7', 'clubs'))
      );
      expect(addResult.valid).toBe(true);

      s = engine.applyAction(s, createAddCardAction('p3', c('7', 'clubs')));
      expect(s.turnPhase).toBe('defending');
      expect(s.table.undefended).toHaveLength(1);
    });

    it('3-player: all non-defenders must pass to end turn', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
          makePlayer('p3', [c('J', 'spades')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      // p1 passes
      let s = engine.applyAction(state, createPassAction('p1'));
      expect(s.turnNumber).toBe(1); // not ended yet

      // p3 passes → all non-defenders done → turn ends
      s = engine.applyAction(s, createPassAction('p3'));
      expect(s.turnNumber).toBe(2);
    });

    it('4-player: attacker and two others must all pass', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
          makePlayer('p3', [c('J', 'spades')]),
          makePlayer('p4', [c('10', 'hearts')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      // p1 passes
      let s = engine.applyAction(state, createPassAction('p1'));
      expect(s.turnNumber).toBe(1);

      // p3 passes
      s = engine.applyAction(s, createPassAction('p3'));
      expect(s.turnNumber).toBe(1);

      // p4 passes → turn ends
      s = engine.applyAction(s, createPassAction('p4'));
      expect(s.turnNumber).toBe(2);
    });
  });

  // -------------------------------------------------------
  // 8. Card drawing at end of turn
  // -------------------------------------------------------
  describe('Card drawing', () => {
    it('players draw up to 6 cards after turn ends', () => {
      const deckCards = [
        c('A', 'spades'),
        c('A', 'clubs'),
        c('A', 'diamonds'),
        c('A', 'hearts'),
        c('K', 'spades'),
        c('K', 'diamonds'),
        c('K', 'hearts'),
        c('Q', 'spades'),
      ];

      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]), // 1 card: will attack, lose 1, need 6
          makePlayer('p2', [c('8', 'spades'), c('Q', 'clubs')]), // 2 cards: will defend, lose 1
        ],
        deck: deckCards,
        trumpCard: deckCards[deckCards.length - 1],
        trumpSuit: 'spades',
      });

      // Attack
      let s = engine.applyAction(state, createAttackAction('p1', c('7', 'spades')));
      // Defend
      s = engine.applyAction(s, createDefendAction('p2', c('7', 'spades'), c('8', 'spades')));
      // Pass
      s = engine.applyAction(s, createPassAction('p1'));

      // After turn: attacker draws first (had 0 cards, draws 6), defender draws last (had 1 card, draws 2 from remaining)
      const p1 = s.players.find(p => p.id === 'p1')!;
      const p2 = s.players.find(p => p.id === 'p2')!;

      expect(p1.hand.length).toBe(6); // drew 6
      expect(p2.hand.length).toBe(Math.min(6, 1 + (deckCards.length - 6))); // drew remainder
    });

    it('attacker draws before defender', () => {
      const deckCards = [c('A', 'spades'), c('A', 'clubs'), c('A', 'diamonds')]; // only 3 left

      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]), // needs 5 more after attack
          makePlayer('p2', [c('8', 'spades'), c('Q', 'clubs')]), // needs 4 more after defend
        ],
        deck: deckCards,
        trumpCard: deckCards[deckCards.length - 1],
        trumpSuit: 'diamonds',
      });

      let s = engine.applyAction(state, createAttackAction('p1', c('7', 'spades')));
      s = engine.applyAction(s, createDefendAction('p2', c('7', 'spades'), c('8', 'spades')));
      s = engine.applyAction(s, createPassAction('p1'));

      // Attacker had 0 cards after attack, gets first dibs on 3 deck cards
      const p1 = s.players.find(p => p.id === 'p1')!;
      const p2 = s.players.find(p => p.id === 'p2')!;

      expect(p1.hand.length).toBe(3); // drew all 3 available
      expect(p2.hand.length).toBe(1); // Qc only, deck empty
    });

    it('no drawing when deck is empty', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades'), c('K', 'clubs')]),
          makePlayer('p2', [c('8', 'spades'), c('Q', 'diamonds')]),
        ],
        deck: [],
      });

      let s = engine.applyAction(state, createAttackAction('p1', c('7', 'spades')));
      s = engine.applyAction(s, createDefendAction('p2', c('7', 'spades'), c('8', 'spades')));
      s = engine.applyAction(s, createPassAction('p1'));

      expect(s.players[0].hand).toHaveLength(1); // Kc only
      expect(s.players[1].hand).toHaveLength(1); // Qd only
    });
  });

  // -------------------------------------------------------
  // 9. Game end conditions
  // -------------------------------------------------------
  describe('Game end', () => {
    it('game ends when one player has no cards and deck is empty', () => {
      // p1 has exactly 1 card, attacks. p2 defends. p1 passes. p1 has 0 cards, deck empty.
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', [c('8', 'spades'), c('Q', 'diamonds')]),
        ],
        deck: [],
      });

      let s = engine.applyAction(state, createAttackAction('p1', c('7', 'spades')));
      s = engine.applyAction(s, createDefendAction('p2', c('7', 'spades'), c('8', 'spades')));
      s = engine.applyAction(s, createPassAction('p1'));

      // p1 has 0 cards, p2 has 1 card → game over
      expect(s.phase).toBe('finished');
      // p2 is the durak (still has cards), p1 wins
      expect(s.winner).toBe('p1');
    });

    it('game ends when all cards played and both empty', () => {
      // Both have 1 card each, deck empty, attack+defend
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', [c('8', 'spades')]),
        ],
        deck: [],
      });

      let s = engine.applyAction(state, createAttackAction('p1', c('7', 'spades')));
      s = engine.applyAction(s, createDefendAction('p2', c('7', 'spades'), c('8', 'spades')));
      s = engine.applyAction(s, createPassAction('p1'));

      // Both have 0 cards → draw (or both out)
      expect(s.phase).toBe('finished');
    });

    it('game continues when deck still has cards', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', [c('8', 'spades'), c('Q', 'diamonds')]),
        ],
        deck: [c('A', 'hearts'), c('K', 'hearts'), c('J', 'hearts'),
               c('10', 'hearts'), c('9', 'hearts'), c('8', 'hearts'),
               c('7', 'hearts'), c('6', 'hearts')],
        trumpCard: c('6', 'hearts'),
        trumpSuit: 'hearts',
      });

      let s = engine.applyAction(state, createAttackAction('p1', c('7', 'spades')));
      s = engine.applyAction(s, createDefendAction('p2', c('7', 'spades'), c('8', 'spades')));
      s = engine.applyAction(s, createPassAction('p1'));

      expect(s.phase).toBe('playing');
      // p1 should have drawn cards
      expect(s.players[0].hand.length).toBeGreaterThan(0);
    });
  });

  // -------------------------------------------------------
  // 10. Turn rotation
  // -------------------------------------------------------
  describe('Turn rotation', () => {
    it('after successful defense, old defender becomes attacker', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades'), c('K', 'clubs')]),
          makePlayer('p2', [c('8', 'spades'), c('Q', 'diamonds')]),
          makePlayer('p3', [c('J', 'hearts'), c('10', 'hearts')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
      });

      let s = engine.applyAction(state, createAttackAction('p1', c('7', 'spades')));
      s = engine.applyAction(s, createDefendAction('p2', c('7', 'spades'), c('8', 'spades')));
      // p1 and p3 pass
      s = engine.applyAction(s, createPassAction('p1'));
      s = engine.applyAction(s, createPassAction('p3'));

      // Successful defense: next attacker = defender's next (defenderIndex=1, skip=0)
      // getNextPlayerIndex(1, 3, 0) = 1 → p2 is attacker
      // defender = (1+1)%3 = 2 → p3
      expect(s.attackerIndex).toBe(1); // old defender attacks
      expect(s.defenderIndex).toBe(2); // next after new attacker
    });

    it('after pick up, defender is skipped – next player attacks', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('A', 'spades'), c('K', 'clubs')]),
          makePlayer('p2', [c('6', 'diamonds'), c('7', 'diamonds')]),
          makePlayer('p3', [c('J', 'hearts'), c('10', 'hearts')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
      });

      let s = engine.applyAction(state, createAttackAction('p1', c('A', 'spades')));
      s = engine.applyAction(s, createPickUpAction('p2'));

      // Pick up: skip=1 → nextAttacker = getNextPlayerIndex(1, 3, 1) = (1+1)%3 = 2 → p3
      expect(s.attackerIndex).toBe(2); // p3 attacks (skipped p2)
      expect(s.defenderIndex).toBe(0); // p1 defends
    });
  });

  // -------------------------------------------------------
  // 11. Edge cases
  // -------------------------------------------------------
  describe('Edge cases', () => {
    it('cannot act when game is finished', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', []),
        ],
        phase: 'finished',
      });

      const result = engine.validateAction(state, createAttackAction('p1', c('7', 'spades')));
      expect(result.valid).toBe(false);
    });

    it('non-existent player is rejected', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', [c('8', 'clubs')]),
        ],
      });

      const result = engine.validateAction(state, createAttackAction('p99', c('7', 'spades')));
      expect(result.valid).toBe(false);
    });

    it('getValidActions returns correct actions for attacker with empty table', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades'), c('K', 'clubs')]),
          makePlayer('p2', [c('8', 'hearts'), c('Q', 'diamonds')]),
        ],
      });

      const actions = engine.getValidActions(state, 'p1');
      // Should have ATTACK actions for each card in hand
      const attackActions = actions.filter(a => a.type === 'ATTACK');
      expect(attackActions.length).toBe(2);
    });

    it('getValidActions returns defend + pick up for defender', () => {
      const attackCard = c('7', 'spades');
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('9', 'spades'), c('6', 'hearts')]),
        ],
        trumpSuit: 'hearts',
        table: { pairs: [], undefended: [attackCard] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const actions = engine.getValidActions(state, 'p2');
      const types = new Set(actions.map(a => a.type));

      expect(types.has('DEFEND')).toBe(true);
      expect(types.has('PICK_UP')).toBe(true);
      expect(types.has('ATTACK')).toBe(false);
      expect(types.has('PASS')).toBe(false);
    });

    it('getValidActions returns pass + add_card for non-defender in adding phase', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'clubs'), c('A', 'diamonds')]),
          makePlayer('p2', [c('Q', 'diamonds'), c('K', 'diamonds')]),
        ],
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
      });

      const actions = engine.getValidActions(state, 'p1');
      const types = new Set(actions.map(a => a.type));

      expect(types.has('PASS')).toBe(true);
      expect(types.has('ADD_CARD')).toBe(true);
      // Only the 7c should be addable (matches 7 from table); 8 matches too
      const addActions = actions.filter(a => a.type === 'ADD_CARD');
      expect(addActions.length).toBeGreaterThanOrEqual(1);
    });
  });

  // -------------------------------------------------------
  // 12. Multi-turn game simulation
  // -------------------------------------------------------
  describe('Multi-turn simulation', () => {
    it('can play multiple turns without errors', () => {
      // Set up a game with known cards where we can script multiple turns
      const state = makeState({
        players: [
          makePlayer('p1', [
            c('6', 'spades'), c('7', 'spades'), c('8', 'spades'),
            c('9', 'spades'), c('10', 'spades'), c('J', 'spades'),
          ]),
          makePlayer('p2', [
            c('6', 'clubs'), c('7', 'clubs'), c('8', 'clubs'),
            c('9', 'clubs'), c('10', 'clubs'), c('J', 'clubs'),
          ]),
        ],
        trumpSuit: 'hearts',
        deck: [c('A', 'hearts')],
        trumpCard: c('A', 'hearts'),
      });

      // Turn 1: p1 attacks 6s, p2 can't defend (different suit, no trump) → picks up
      // Actually 6c can't beat 6s (different suit, neither trump). So p2 picks up.
      let s = engine.applyAction(state, createAttackAction('p1', c('6', 'spades')));
      s = engine.applyAction(s, createPickUpAction('p2'));

      expect(s.turnNumber).toBe(2);
      expect(s.phase).toBe('playing');

      // p1 drew from deck (had 5 cards after attack, draws 1 from deck to get 6)
      const p1 = s.players.find(p => p.id === 'p1')!;
      expect(p1.hand.length).toBe(6);

      // p2 has 6 original + 1 picked up = 7
      const p2 = s.players.find(p => p.id === 'p2')!;
      expect(p2.hand.length).toBe(7);

      // Turn 2: p1 attacks again (same attacker after pickup)
      const attackCard2 = p1.hand[0];
      s = engine.applyAction(s, createAttackAction(s.players[s.attackerIndex].id, attackCard2));
      expect(s.turnPhase).toBe('defending');
    });
  });

  // -------------------------------------------------------
  // 13. Client state generation
  // -------------------------------------------------------
  describe('toClientState', () => {
    it('hides other players hands', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades'), c('K', 'clubs')]),
          makePlayer('p2', [c('8', 'hearts'), c('Q', 'diamonds'), c('J', 'clubs')]),
        ],
      });

      const clientState = engine.toClientState(state, 'p1');
      expect(clientState.myHand).toHaveLength(2);
      expect(clientState.myPlayerId).toBe('p1');
      expect(clientState.players[0].cardCount).toBe(2);
      expect(clientState.players[1].cardCount).toBe(3);
      // No hand property on public players
      expect((clientState.players[0] as any).hand).toBeUndefined();
    });

    it('canAct is true for attacker during attacking phase', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('7', 'spades')]),
          makePlayer('p2', [c('8', 'clubs')]),
        ],
        turnPhase: 'attacking',
        attackerIndex: 0,
      });

      const cs1 = engine.toClientState(state, 'p1');
      expect(cs1.canAct).toBe(true);

      const cs2 = engine.toClientState(state, 'p2');
      expect(cs2.canAct).toBe(false);
    });

    it('canAct is true for defender when there are undefended cards', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('9', 'spades')]),
        ],
        table: { pairs: [], undefended: [c('7', 'spades')] },
        turnPhase: 'defending',
        currentPlayerIndex: 1,
      });

      const cs = engine.toClientState(state, 'p2');
      expect(cs.canAct).toBe(true);
    });

    it('canAct is true for non-defenders in adding phase (who have not passed)', () => {
      const state = makeState({
        players: [
          makePlayer('p1', [c('K', 'clubs')]),
          makePlayer('p2', [c('Q', 'diamonds')]),
          makePlayer('p3', [c('J', 'spades')]),
        ],
        attackerIndex: 0,
        defenderIndex: 1,
        table: {
          pairs: [{ attack: c('7', 'spades'), defense: c('8', 'spades') }],
          undefended: [],
        },
        turnPhase: 'adding',
        passedPlayers: ['p1'], // p1 already passed
      });

      // p1 passed → cannot act
      expect(engine.toClientState(state, 'p1').canAct).toBe(false);
      // p2 is defender → cannot add
      expect(engine.toClientState(state, 'p2').canAct).toBe(false);
      // p3 hasn't passed → can act
      expect(engine.toClientState(state, 'p3').canAct).toBe(true);
    });
  });
});
