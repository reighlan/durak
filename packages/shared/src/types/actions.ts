import type { Card } from './card.js';

export type ActionType =
  | 'ATTACK'
  | 'DEFEND'
  | 'TRANSFER'
  | 'ADD_CARD'
  | 'PICK_UP'
  | 'PASS';

export interface AttackAction {
  readonly type: 'ATTACK';
  readonly playerId: string;
  readonly card: Card;
}

export interface DefendAction {
  readonly type: 'DEFEND';
  readonly playerId: string;
  readonly attackCard: Card; // Which attack card to defend against
  readonly defendCard: Card; // Card used to defend
}

export interface TransferAction {
  readonly type: 'TRANSFER';
  readonly playerId: string;
  readonly card: Card; // Card of same rank to transfer attack
}

export interface AddCardAction {
  readonly type: 'ADD_CARD';
  readonly playerId: string;
  readonly card: Card; // Card to add to attack (must match rank on table)
}

export interface PickUpAction {
  readonly type: 'PICK_UP';
  readonly playerId: string;
}

export interface PassAction {
  readonly type: 'PASS';
  readonly playerId: string;
}

export type GameAction =
  | AttackAction
  | DefendAction
  | TransferAction
  | AddCardAction
  | PickUpAction
  | PassAction;

export function createAttackAction(playerId: string, card: Card): AttackAction {
  return { type: 'ATTACK', playerId, card };
}

export function createDefendAction(
  playerId: string,
  attackCard: Card,
  defendCard: Card
): DefendAction {
  return { type: 'DEFEND', playerId, attackCard, defendCard };
}

export function createTransferAction(
  playerId: string,
  card: Card
): TransferAction {
  return { type: 'TRANSFER', playerId, card };
}

export function createAddCardAction(
  playerId: string,
  card: Card
): AddCardAction {
  return { type: 'ADD_CARD', playerId, card };
}

export function createPickUpAction(playerId: string): PickUpAction {
  return { type: 'PICK_UP', playerId };
}

export function createPassAction(playerId: string): PassAction {
  return { type: 'PASS', playerId };
}
