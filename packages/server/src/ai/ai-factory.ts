import type { AIDifficulty } from '@durak/shared';
import type { AIStrategy } from './ai-strategy.js';
import { RuleBasedStrategy } from './strategies/rule-based-strategy.js';
import { MCTSStrategy } from './strategies/mcts-strategy.js';

export function createAIStrategy(difficulty: AIDifficulty): AIStrategy {
  switch (difficulty) {
    case 'easy':
      return new RuleBasedStrategy('easy');
    case 'medium':
      return new RuleBasedStrategy('medium');
    case 'hard':
      return new MCTSStrategy('hard');
    case 'expert':
      return new MCTSStrategy('expert');
    default:
      return new RuleBasedStrategy('easy');
  }
}
