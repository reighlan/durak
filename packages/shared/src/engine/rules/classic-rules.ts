import type { GameState, TableState } from '../../types/game-state.js';
import type { GameAction, AttackAction, DefendAction, AddCardAction, TransferAction } from '../../types/actions.js';
import type { Card, Rank } from '../../types/card.js';
import { canBeat, cardsEqual } from '../../types/card.js';
import type { RuleSet, RuleValidator, ValidationResult } from './rule-interface.js';
import { VALID, invalid } from './rule-interface.js';

// Helper functions
function getPlayer(state: GameState, playerId: string) {
  return state.players.find(p => p.id === playerId);
}

function playerHasCard(state: GameState, playerId: string, card: Card): boolean {
  const player = getPlayer(state, playerId);
  return player?.hand.some(c => cardsEqual(c, card)) ?? false;
}

function getTableRanks(table: TableState): Set<Rank> {
  const ranks = new Set<Rank>();
  for (const pair of table.pairs) {
    ranks.add(pair.attack.rank);
    if (pair.defense) {
      ranks.add(pair.defense.rank);
    }
  }
  for (const card of table.undefended) {
    ranks.add(card.rank);
  }
  return ranks;
}

function getTotalAttackCards(table: TableState): number {
  return table.pairs.length + table.undefended.length;
}

// Validators

const playerExistsValidator: RuleValidator = {
  name: 'playerExists',
  priority: 0,
  validate(state: GameState, action: GameAction): ValidationResult {
    const player = getPlayer(state, action.playerId);
    if (!player) {
      return invalid('Player not found');
    }
    return VALID;
  },
};

const gameInProgressValidator: RuleValidator = {
  name: 'gameInProgress',
  priority: 1,
  validate(state: GameState, _action: GameAction): ValidationResult {
    if (state.phase !== 'playing') {
      return invalid('Game is not in progress');
    }
    return VALID;
  },
};

const playerHasCardValidator: RuleValidator = {
  name: 'playerHasCard',
  priority: 10,
  validate(state: GameState, action: GameAction): ValidationResult {
    if (action.type === 'PICK_UP' || action.type === 'PASS') {
      return VALID;
    }

    const card = 'card' in action ? action.card :
                 'defendCard' in action ? action.defendCard : null;

    if (card && !playerHasCard(state, action.playerId, card)) {
      return invalid('You do not have this card');
    }
    return VALID;
  },
};

const attackValidator: RuleValidator = {
  name: 'attack',
  priority: 20,
  validate(state: GameState, action: GameAction): ValidationResult {
    if (action.type !== 'ATTACK') return VALID;

    const attackAction = action as AttackAction;
    const attackerPlayer = state.players[state.attackerIndex];
    const defenderPlayer = state.players[state.defenderIndex];

    // Must be attacker or have passed already been triggered
    if (attackAction.playerId !== attackerPlayer.id) {
      return invalid('Only the attacker can attack');
    }

    // Check if table is empty (first attack) or card matches table ranks
    if (getTotalAttackCards(state.table) > 0) {
      const tableRanks = getTableRanks(state.table);
      if (!tableRanks.has(attackAction.card.rank)) {
        return invalid('Card rank must match a card on the table');
      }
    }

    // Check max cards
    const maxCards = Math.min(
      state.config.maxTableCards,
      defenderPlayer.hand.length
    );
    if (getTotalAttackCards(state.table) >= maxCards) {
      return invalid('Cannot add more attack cards');
    }

    return VALID;
  },
};

const defendValidator: RuleValidator = {
  name: 'defend',
  priority: 20,
  validate(state: GameState, action: GameAction): ValidationResult {
    if (action.type !== 'DEFEND') return VALID;

    const defendAction = action as DefendAction;
    const defenderPlayer = state.players[state.defenderIndex];

    // Must be defender
    if (defendAction.playerId !== defenderPlayer.id) {
      return invalid('Only the defender can defend');
    }

    // Must be in defending phase
    if (state.turnPhase !== 'defending' && state.turnPhase !== 'attacking') {
      return invalid('Cannot defend right now');
    }

    // Attack card must be on table and undefended
    const isUndefended = state.table.undefended.some(c =>
      cardsEqual(c, defendAction.attackCard)
    );
    if (!isUndefended) {
      return invalid('This attack card is not on the table or already defended');
    }

    // Defense card must beat attack card
    if (!canBeat(defendAction.attackCard, defendAction.defendCard, state.trumpSuit)) {
      return invalid('This card cannot beat the attack card');
    }

    return VALID;
  },
};

const addCardValidator: RuleValidator = {
  name: 'addCard',
  priority: 20,
  validate(state: GameState, action: GameAction): ValidationResult {
    if (action.type !== 'ADD_CARD') return VALID;

    const addAction = action as AddCardAction;
    const defenderPlayer = state.players[state.defenderIndex];

    // Cannot add if you're the defender
    if (addAction.playerId === defenderPlayer.id) {
      return invalid('Defender cannot add cards');
    }

    // Must be in the right phase (attacking, defending, or adding)
    // Non-defenders can throw in cards while defender is defending
    if (state.turnPhase !== 'attacking' && state.turnPhase !== 'defending' && state.turnPhase !== 'adding') {
      return invalid('Cannot add cards right now');
    }

    // Player must not have already passed (during adding phase)
    if (state.turnPhase === 'adding' && state.passedPlayers.includes(addAction.playerId)) {
      return invalid('You have already passed this round');
    }

    // Card rank must match table
    const tableRanks = getTableRanks(state.table);
    if (tableRanks.size === 0) {
      return invalid('Cannot add cards to empty table');
    }
    if (!tableRanks.has(addAction.card.rank)) {
      return invalid('Card rank must match a card on the table');
    }

    // Check max cards - use defender's current hand + undefended cards they'd have to pick up
    const maxCards = Math.min(
      state.config.maxTableCards,
      defenderPlayer.hand.length + state.table.undefended.length
    );
    if (getTotalAttackCards(state.table) >= maxCards) {
      return invalid('Cannot add more attack cards');
    }

    return VALID;
  },
};

const transferValidator: RuleValidator = {
  name: 'transfer',
  priority: 20,
  validate(state: GameState, action: GameAction): ValidationResult {
    if (action.type !== 'TRANSFER') return VALID;

    // Transfer is only allowed in Perevodnoy variant
    if (state.config.variant !== 'perevodnoy') {
      return invalid('Transfer is not allowed in this game variant');
    }

    const transferAction = action as TransferAction;
    const defenderPlayer = state.players[state.defenderIndex];

    // Must be defender
    if (transferAction.playerId !== defenderPlayer.id) {
      return invalid('Only the defender can transfer');
    }

    // Can only transfer if all attack cards are the same rank and undefended
    if (state.table.pairs.length > 0) {
      return invalid('Cannot transfer after defending any cards');
    }

    // Transfer card must match rank of undefended cards
    if (state.table.undefended.length === 0) {
      return invalid('No cards to transfer');
    }

    const attackRank = state.table.undefended[0].rank;
    if (transferAction.card.rank !== attackRank) {
      return invalid('Transfer card must match the attack card rank');
    }

    return VALID;
  },
};

const pickUpValidator: RuleValidator = {
  name: 'pickUp',
  priority: 20,
  validate(state: GameState, action: GameAction): ValidationResult {
    if (action.type !== 'PICK_UP') return VALID;

    const defenderPlayer = state.players[state.defenderIndex];

    // Must be defender
    if (action.playerId !== defenderPlayer.id) {
      return invalid('Only the defender can pick up');
    }

    // Must have cards on table
    if (getTotalAttackCards(state.table) === 0) {
      return invalid('No cards to pick up');
    }

    return VALID;
  },
};

const passValidator: RuleValidator = {
  name: 'pass',
  priority: 20,
  validate(state: GameState, action: GameAction): ValidationResult {
    if (action.type !== 'PASS') return VALID;

    const defenderPlayer = state.players[state.defenderIndex];

    // Defender cannot pass
    if (action.playerId === defenderPlayer.id) {
      return invalid('Defender cannot pass, use pick up instead');
    }

    // Must be in adding phase to pass (all cards defended)
    if (state.turnPhase !== 'adding') {
      return invalid('Cannot pass right now');
    }

    // Must have cards on table
    if (getTotalAttackCards(state.table) === 0) {
      return invalid('Cannot pass with empty table');
    }

    // All attacks must be defended (should be true in adding phase)
    if (state.table.undefended.length > 0) {
      return invalid('Cannot pass while there are undefended cards');
    }

    // Player must not have already passed
    if (state.passedPlayers.includes(action.playerId)) {
      return invalid('You have already passed');
    }

    return VALID;
  },
};

// Classic Rules implementation
export class ClassicRules implements RuleSet {
  readonly name = 'classic';
  readonly validators: readonly RuleValidator[] = [
    playerExistsValidator,
    gameInProgressValidator,
    playerHasCardValidator,
    attackValidator,
    defendValidator,
    addCardValidator,
    transferValidator,
    pickUpValidator,
    passValidator,
  ].sort((a, b) => a.priority - b.priority);

  validateAction(state: GameState, action: GameAction): ValidationResult {
    for (const validator of this.validators) {
      const result = validator.validate(state, action);
      if (!result.valid) {
        return result;
      }
    }
    return VALID;
  }

  getValidActions(state: GameState, playerId: string): readonly GameAction[] {
    const actions: GameAction[] = [];
    const player = getPlayer(state, playerId);
    if (!player) return actions;

    const isAttacker = state.players[state.attackerIndex].id === playerId;
    const isDefender = state.players[state.defenderIndex].id === playerId;

    // Attack actions
    if (isAttacker) {
      for (const card of player.hand) {
        const action: AttackAction = { type: 'ATTACK', playerId, card };
        if (this.validateAction(state, action).valid) {
          actions.push(action);
        }
      }
    }

    // Defend actions
    if (isDefender) {
      for (const attackCard of state.table.undefended) {
        for (const defendCard of player.hand) {
          const action: DefendAction = {
            type: 'DEFEND',
            playerId,
            attackCard,
            defendCard
          };
          if (this.validateAction(state, action).valid) {
            actions.push(action);
          }
        }
      }

      // Pick up action
      const pickUpAction = { type: 'PICK_UP' as const, playerId };
      if (this.validateAction(state, pickUpAction).valid) {
        actions.push(pickUpAction);
      }

      // Transfer action (for perevodnoy)
      if (state.config.variant === 'perevodnoy') {
        for (const card of player.hand) {
          const action: TransferAction = { type: 'TRANSFER', playerId, card };
          if (this.validateAction(state, action).valid) {
            actions.push(action);
          }
        }
      }
    }

    // Add card actions (for non-defenders)
    if (!isDefender) {
      for (const card of player.hand) {
        const action: AddCardAction = { type: 'ADD_CARD', playerId, card };
        if (this.validateAction(state, action).valid) {
          actions.push(action);
        }
      }
    }

    // Pass action
    if (!isDefender) {
      const passAction = { type: 'PASS' as const, playerId };
      if (this.validateAction(state, passAction).valid) {
        actions.push(passAction);
      }
    }

    return actions;
  }
}

export const classicRules = new ClassicRules();
