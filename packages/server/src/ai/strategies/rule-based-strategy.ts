import {
  GameState,
  GameAction,
  Card,
  Suit,
  getRankValue,
} from '@durak/shared';
import type { AIStrategy } from '../ai-strategy.js';

type Difficulty = 'easy' | 'medium';

export class RuleBasedStrategy implements AIStrategy {
  readonly name: string;
  private readonly difficulty: Difficulty;

  constructor(difficulty: Difficulty) {
    this.difficulty = difficulty;
    this.name = `rule-based-${difficulty}`;
  }

  selectAction(
    state: GameState,
    playerId: string,
    validActions: readonly GameAction[]
  ): GameAction | null {
    if (validActions.length === 0) return null;

    const player = state.players.find(p => p.id === playerId);
    if (!player) return null;

    const isDefender = state.players[state.defenderIndex].id === playerId;

    if (isDefender) {
      return this.selectDefenseAction(state, player.hand, validActions);
    } else {
      return this.selectAttackAction(state, player.hand, validActions);
    }
  }

  private selectDefenseAction(
    state: GameState,
    hand: readonly Card[],
    validActions: readonly GameAction[]
  ): GameAction | null {
    const defendActions = validActions.filter(a => a.type === 'DEFEND');
    const pickUpAction = validActions.find(a => a.type === 'PICK_UP');

    if (defendActions.length === 0) {
      return pickUpAction ?? null;
    }

    // Group defenses by attack card
    const defensesByAttack = new Map<string, GameAction[]>();
    for (const action of defendActions) {
      if (action.type !== 'DEFEND') continue;
      const key = action.attackCard.id;
      if (!defensesByAttack.has(key)) {
        defensesByAttack.set(key, []);
      }
      defensesByAttack.get(key)!.push(action);
    }

    // For each undefended card, pick the best defense
    for (const [, defenses] of defensesByAttack) {
      const bestDefense = this.pickBestDefense(defenses, state.trumpSuit);
      if (bestDefense) {
        return bestDefense;
      }
    }

    // If we can't defend well, pick up (easy mode picks up more readily)
    if (this.difficulty === 'easy') {
      const trumpsInHand = hand.filter(c => c.suit === state.trumpSuit).length;
      if (trumpsInHand <= 1 && pickUpAction) {
        return pickUpAction;
      }
    }

    // Try any defense
    return defendActions[0] ?? pickUpAction ?? null;
  }

  private pickBestDefense(
    defenses: GameAction[],
    trumpSuit: Suit
  ): GameAction | null {
    if (defenses.length === 0) return null;

    // Sort by preference: non-trump low rank first, then trump
    const sorted = [...defenses].sort((a, b) => {
      if (a.type !== 'DEFEND' || b.type !== 'DEFEND') return 0;

      const aIsTrump = a.defendCard.suit === trumpSuit;
      const bIsTrump = b.defendCard.suit === trumpSuit;

      // Prefer non-trump
      if (aIsTrump !== bIsTrump) {
        return aIsTrump ? 1 : -1;
      }

      // Among same type, prefer lower rank
      return getRankValue(a.defendCard.rank) - getRankValue(b.defendCard.rank);
    });

    return sorted[0];
  }

  private selectAttackAction(
    state: GameState,
    hand: readonly Card[],
    validActions: readonly GameAction[]
  ): GameAction | null {
    const attackActions = validActions.filter(a => a.type === 'ATTACK' || a.type === 'ADD_CARD');
    const passAction = validActions.find(a => a.type === 'PASS');

    // If no attacks available, pass
    if (attackActions.length === 0) {
      return passAction ?? null;
    }

    // On empty table, attack with lowest non-trump
    if (state.table.pairs.length === 0 && state.table.undefended.length === 0) {
      return this.selectInitialAttack(attackActions, state.trumpSuit, hand);
    }

    // Adding cards to attack - be more selective in medium mode
    if (this.difficulty === 'medium') {
      // Only add if defender has few cards
      const defender = state.players[state.defenderIndex];
      if (defender.hand.length <= 2) {
        const addAction = this.selectCardToAdd(attackActions, state.trumpSuit, hand);
        if (addAction) return addAction;
      }
      return passAction ?? attackActions[0];
    }

    // Easy mode: randomly add or pass
    if (Math.random() < 0.5 && passAction) {
      return passAction;
    }

    return this.selectCardToAdd(attackActions, state.trumpSuit, hand) ?? passAction ?? null;
  }

  private selectInitialAttack(
    actions: readonly GameAction[],
    trumpSuit: Suit,
    _hand: readonly Card[]
  ): GameAction | null {
    // Sort by: non-trump first, then by rank
    const sorted = [...actions].sort((a, b) => {
      const cardA = 'card' in a ? a.card : null;
      const cardB = 'card' in b ? b.card : null;
      if (!cardA || !cardB) return 0;

      const aIsTrump = cardA.suit === trumpSuit;
      const bIsTrump = cardB.suit === trumpSuit;

      if (aIsTrump !== bIsTrump) {
        return aIsTrump ? 1 : -1;
      }

      return getRankValue(cardA.rank) - getRankValue(cardB.rank);
    });

    return sorted[0] ?? null;
  }

  private selectCardToAdd(
    actions: readonly GameAction[],
    trumpSuit: Suit,
    _hand: readonly Card[]
  ): GameAction | null {
    // Don't add trumps if possible
    const nonTrumpAdds = actions.filter(a => {
      if (a.type !== 'ADD_CARD' && a.type !== 'ATTACK') return false;
      const card = 'card' in a ? a.card : null;
      return card && card.suit !== trumpSuit;
    });

    if (nonTrumpAdds.length > 0) {
      // Pick lowest rank
      const sorted = [...nonTrumpAdds].sort((a, b) => {
        const cardA = 'card' in a ? a.card : null;
        const cardB = 'card' in b ? b.card : null;
        if (!cardA || !cardB) return 0;
        return getRankValue(cardA.rank) - getRankValue(cardB.rank);
      });
      return sorted[0];
    }

    return null;
  }
}
