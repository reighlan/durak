import type { GameState, GameAction } from '@durak/shared';

export interface AIStrategy {
  readonly name: string;
  selectAction(
    state: GameState,
    playerId: string,
    validActions: readonly GameAction[]
  ): GameAction | null;
}
