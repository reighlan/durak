import {
  GameState,
  GameAction,
  GameEngine,
  Card,
  SUITS,
  RANKS,
  createCard,
} from '@durak/shared';
import type { AIStrategy } from '../ai-strategy.js';

interface MCTSNode {
  state: GameState;
  action: GameAction | null; // Action that led to this state
  parent: MCTSNode | null;
  children: MCTSNode[];
  visits: number;
  wins: number;
  untriedActions: GameAction[];
  playerId: string;
}

type Difficulty = 'hard' | 'expert';

export class MCTSStrategy implements AIStrategy {
  readonly name: string;
  private readonly engine: GameEngine;
  private readonly iterationLimit: number;
  private readonly explorationConstant: number;

  constructor(difficulty: Difficulty) {
    this.name = `mcts-${difficulty}`;
    this.engine = new GameEngine();

    // Adjust parameters based on difficulty
    this.iterationLimit = difficulty === 'expert' ? 1000 : 500;
    this.explorationConstant = Math.sqrt(2);
  }

  selectAction(
    state: GameState,
    playerId: string,
    validActions: readonly GameAction[]
  ): GameAction | null {
    if (validActions.length === 0) return null;
    if (validActions.length === 1) return validActions[0];

    // Determinize: create a state where we guess opponents' cards
    const determinizedState = this.determinize(state, playerId);

    // Run MCTS
    const bestAction = this.runMCTS(determinizedState, playerId, validActions);
    return bestAction;
  }

  private determinize(state: GameState, playerId: string): GameState {
    // Get all cards not visible to this player
    const player = state.players.find(p => p.id === playerId);
    if (!player) return state;

    const myCards = new Set(player.hand.map(c => c.id));
    const tableCards = new Set([
      ...state.table.pairs.flatMap(p => [p.attack.id, p.defense?.id].filter(Boolean)),
      ...state.table.undefended.map(c => c.id),
    ]);
    const trumpCardId = state.trumpCard?.id;

    // Collect all unknown cards (deck + other players' hands)
    const allCards = this.createFullDeck();
    const unknownCards = allCards.filter(c =>
      !myCards.has(c.id) &&
      !tableCards.has(c.id) &&
      c.id !== trumpCardId
    );

    // Shuffle unknown cards
    const shuffled = this.shuffle(unknownCards);

    // Distribute to deck and other players
    let cardIndex = 0;
    const newPlayers = state.players.map(p => {
      if (p.id === playerId) return p;

      // Assign random cards to this opponent
      const handSize = p.hand.length;
      const newHand = shuffled.slice(cardIndex, cardIndex + handSize);
      cardIndex += handSize;
      return { ...p, hand: newHand };
    });

    // Remaining cards go to deck (excluding trump card at bottom)
    const deckSize = state.deck.length;
    let newDeck: Card[];
    if (state.trumpCard) {
      newDeck = [...shuffled.slice(cardIndex, cardIndex + deckSize - 1), state.trumpCard];
    } else {
      newDeck = shuffled.slice(cardIndex, cardIndex + deckSize);
    }

    return {
      ...state,
      players: newPlayers,
      deck: newDeck,
    };
  }

  private runMCTS(
    state: GameState,
    playerId: string,
    validActions: readonly GameAction[]
  ): GameAction {
    // Create root node
    const root: MCTSNode = {
      state,
      action: null,
      parent: null,
      children: [],
      visits: 0,
      wins: 0,
      untriedActions: [...validActions],
      playerId,
    };

    for (let i = 0; i < this.iterationLimit; i++) {
      // Selection
      let node = this.select(root);

      // Expansion
      if (node.untriedActions.length > 0 && node.state.phase === 'playing') {
        node = this.expand(node);
      }

      // Simulation
      const result = this.simulate(node.state, playerId);

      // Backpropagation
      this.backpropagate(node, result);
    }

    // Select best action based on visits
    return this.getBestAction(root, validActions);
  }

  private select(node: MCTSNode): MCTSNode {
    while (node.untriedActions.length === 0 && node.children.length > 0) {
      node = this.selectChild(node);
    }
    return node;
  }

  private selectChild(node: MCTSNode): MCTSNode {
    // UCB1 selection
    let bestChild = node.children[0];
    let bestValue = -Infinity;

    for (const child of node.children) {
      const exploitation = child.wins / (child.visits + 1);
      const exploration = this.explorationConstant *
        Math.sqrt(Math.log(node.visits + 1) / (child.visits + 1));
      const value = exploitation + exploration;

      if (value > bestValue) {
        bestValue = value;
        bestChild = child;
      }
    }

    return bestChild;
  }

  private expand(node: MCTSNode): MCTSNode {
    // Pick a random untried action
    const actionIndex = Math.floor(Math.random() * node.untriedActions.length);
    const action = node.untriedActions.splice(actionIndex, 1)[0];

    // Apply action to get new state
    let newState: GameState;
    try {
      newState = this.engine.applyAction(node.state, action);
    } catch {
      // Invalid action, return current node
      return node;
    }

    // Get valid actions for next player
    const currentPlayerId = newState.players[newState.currentPlayerIndex].id;
    const nextActions = this.engine.getValidActions(newState, currentPlayerId);

    const child: MCTSNode = {
      state: newState,
      action,
      parent: node,
      children: [],
      visits: 0,
      wins: 0,
      untriedActions: [...nextActions],
      playerId: currentPlayerId,
    };

    node.children.push(child);
    return child;
  }

  private simulate(state: GameState, playerId: string): number {
    let currentState = state;
    let depth = 0;
    const maxDepth = 50; // Prevent infinite loops

    while (currentState.phase === 'playing' && depth < maxDepth) {
      const currentPlayerId = currentState.players[currentState.currentPlayerIndex].id;
      const actions = this.engine.getValidActions(currentState, currentPlayerId);

      if (actions.length === 0) break;

      // Random playout with light heuristics
      const action = this.selectSimulationAction(actions, currentState);

      try {
        currentState = this.engine.applyAction(currentState, action);
      } catch {
        break;
      }

      depth++;
    }

    // Evaluate final position
    return this.evaluate(currentState, playerId);
  }

  private selectSimulationAction(
    actions: readonly GameAction[],
    _state: GameState
  ): GameAction {
    // Light random playout with some heuristics
    // Prefer defending over picking up
    const defendActions = actions.filter(a => a.type === 'DEFEND');
    if (defendActions.length > 0 && Math.random() < 0.7) {
      return defendActions[Math.floor(Math.random() * defendActions.length)];
    }

    // Random otherwise
    return actions[Math.floor(Math.random() * actions.length)];
  }

  private evaluate(state: GameState, playerId: string): number {
    if (state.phase !== 'finished') {
      // Heuristic evaluation
      const player = state.players.find(p => p.id === playerId);
      if (!player) return 0;

      // Score based on hand size (fewer cards is better)
      const myCards = player.hand.length;
      const avgOpponentCards = state.players
        .filter(p => p.id !== playerId)
        .reduce((sum, p) => sum + p.hand.length, 0) / (state.players.length - 1);

      return (avgOpponentCards - myCards) / 10;
    }

    // Game over
    const durakId = state.players.find(p => p.hand.length > 0)?.id;

    if (durakId === playerId) {
      return 0; // Lost (became durak)
    }

    // Won or at least not durak
    return 1;
  }

  private backpropagate(node: MCTSNode | null, result: number): void {
    while (node) {
      node.visits++;
      node.wins += result;
      node = node.parent;
    }
  }

  private getBestAction(
    root: MCTSNode,
    validActions: readonly GameAction[]
  ): GameAction {
    let bestVisits = -1;
    let bestAction: GameAction | null = null;

    for (const child of root.children) {
      if (child.visits > bestVisits && child.action) {
        bestVisits = child.visits;
        bestAction = child.action;
      }
    }

    // Fallback to random valid action
    return bestAction ?? validActions[Math.floor(Math.random() * validActions.length)];
  }

  private createFullDeck(): Card[] {
    const deck: Card[] = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push(createCard(suit, rank));
      }
    }
    return deck;
  }

  private shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}
