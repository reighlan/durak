import type { GameState } from '../../types/game-state.js';
import type { GameAction } from '../../types/actions.js';

export interface ValidationResult {
  readonly valid: boolean;
  readonly error?: string;
}

export interface RuleValidator {
  readonly name: string;
  readonly priority: number; // Lower = checked first
  validate(state: GameState, action: GameAction): ValidationResult;
}

export interface RuleSet {
  readonly name: string;
  readonly validators: readonly RuleValidator[];

  validateAction(state: GameState, action: GameAction): ValidationResult;
  getValidActions(state: GameState, playerId: string): readonly GameAction[];
}

export function createValidationResult(valid: boolean, error?: string): ValidationResult {
  return { valid, error };
}

export const VALID: ValidationResult = { valid: true };

export function invalid(error: string): ValidationResult {
  return { valid: false, error };
}
