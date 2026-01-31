import { useCallback, useMemo } from 'react';
import { getSocket } from '../services/socket';
import { useGameStore } from '../store/game-store';
import type { Card, GameAction } from '@durak/shared';
import { cardsEqual, canBeat } from '@durak/shared';

export function useGame() {
  const { gameState, selectedCard, error, setSelectedCard, setError } = useGameStore();

  const isMyTurn = useMemo(() => {
    if (!gameState) return false;
    return gameState.canAct;
  }, [gameState]);

  const isAttacker = useMemo(() => {
    if (!gameState) return false;
    return gameState.players[gameState.attackerIndex]?.id === gameState.myPlayerId;
  }, [gameState]);

  const isDefender = useMemo(() => {
    if (!gameState) return false;
    return gameState.players[gameState.defenderIndex]?.id === gameState.myPlayerId;
  }, [gameState]);

  const canAttackWith = useCallback(
    (card: Card): boolean => {
      if (!gameState || !isAttacker) return false;
      if (gameState.phase !== 'playing') return false;
      // Only attack during attacking phase
      if (gameState.turnPhase !== 'attacking') return false;

      // Can attack with any card on empty table
      if (gameState.table.pairs.length === 0 && gameState.table.undefended.length === 0) {
        return true;
      }

      // Must match a rank on the table
      const tableRanks = new Set<string>();
      for (const pair of gameState.table.pairs) {
        tableRanks.add(pair.attack.rank);
        if (pair.defense) tableRanks.add(pair.defense.rank);
      }
      for (const c of gameState.table.undefended) {
        tableRanks.add(c.rank);
      }

      return tableRanks.has(card.rank);
    },
    [gameState, isAttacker]
  );

  const canDefendWith = useCallback(
    (card: Card, againstCard: Card): boolean => {
      if (!gameState || !isDefender) {
        console.log('canDefendWith early return', { gameState: !!gameState, isDefender });
        return false;
      }
      const result = canBeat(againstCard, card, gameState.trumpSuit);
      console.log('canBeat result:', result, {
        attackCard: againstCard,
        defendCard: card,
        trumpSuit: gameState.trumpSuit,
        attackIsTrump: againstCard.suit === gameState.trumpSuit,
        defendIsTrump: card.suit === gameState.trumpSuit,
      });
      return result;
    },
    [gameState, isDefender]
  );

  const canAddCard = useCallback(
    (card: Card): boolean => {
      if (!gameState || isDefender) return false;
      if (gameState.phase !== 'playing') return false;
      
      // Can add during attacking, defending, or adding phase (non-defenders can throw in while defender is defending)
      if (gameState.turnPhase !== 'adding' && gameState.turnPhase !== 'attacking' && gameState.turnPhase !== 'defending') return false;
      
      // During adding phase, check if player has already passed
      if (gameState.turnPhase === 'adding' && gameState.passedPlayers.includes(gameState.myPlayerId)) {
        return false;
      }
      
      if (gameState.table.pairs.length === 0 && gameState.table.undefended.length === 0) {
        return false;
      }

      // Must match a rank on the table
      const tableRanks = new Set<string>();
      for (const pair of gameState.table.pairs) {
        tableRanks.add(pair.attack.rank);
        if (pair.defense) tableRanks.add(pair.defense.rank);
      }
      for (const c of gameState.table.undefended) {
        tableRanks.add(c.rank);
      }

      return tableRanks.has(card.rank);
    },
    [gameState, isDefender]
  );

  const sendAction = useCallback(
    (action: GameAction): Promise<void> => {
      return new Promise((resolve, reject) => {
        const socket = getSocket();
        socket.emit('game:action', action, (response) => {
          if (response.success) {
            setSelectedCard(null);
            resolve();
          } else {
            setError(response.error || 'Action failed');
            reject(new Error(response.error || 'Action failed'));
          }
        });
      });
    },
    [setSelectedCard, setError]
  );

  const attack = useCallback(
    (card: Card): Promise<void> => {
      if (!gameState) return Promise.reject(new Error('No game state'));
      return sendAction({
        type: 'ATTACK',
        playerId: gameState.myPlayerId,
        card,
      });
    },
    [gameState, sendAction]
  );

  const defend = useCallback(
    (attackCard: Card, defendCard: Card): Promise<void> => {
      if (!gameState) return Promise.reject(new Error('No game state'));
      return sendAction({
        type: 'DEFEND',
        playerId: gameState.myPlayerId,
        attackCard,
        defendCard,
      });
    },
    [gameState, sendAction]
  );

  const addCard = useCallback(
    (card: Card): Promise<void> => {
      if (!gameState) return Promise.reject(new Error('No game state'));
      return sendAction({
        type: 'ADD_CARD',
        playerId: gameState.myPlayerId,
        card,
      });
    },
    [gameState, sendAction]
  );

  const pickUp = useCallback((): Promise<void> => {
    if (!gameState) return Promise.reject(new Error('No game state'));
    return sendAction({
      type: 'PICK_UP',
      playerId: gameState.myPlayerId,
    });
  }, [gameState, sendAction]);

  const pass = useCallback((): Promise<void> => {
    if (!gameState) return Promise.reject(new Error('No game state'));
    return sendAction({
      type: 'PASS',
      playerId: gameState.myPlayerId,
    });
  }, [gameState, sendAction]);

  const handleCardClick = useCallback(
    (card: Card) => {
      if (!gameState || !isMyTurn) return;

      if (isDefender) {
        // If we have a selected card and clicked an undefended card, defend
        if (selectedCard) {
          const targetCard = gameState.table.undefended.find((c) => cardsEqual(c, card));
          if (targetCard && canDefendWith(selectedCard, targetCard)) {
            defend(targetCard, selectedCard);
            return;
          }
        }
      // Select the card from hand
      if (gameState.myHand.some((c) => cardsEqual(c, card))) {
        // Toggle selection: if same card clicked, deselect; otherwise select the new card
        const isSameCard = selectedCard && cardsEqual(selectedCard, card);
        setSelectedCard(isSameCard ? null : card);
      }
      } else if (isAttacker) {
        // Attack or add with the card
        if (canAttackWith(card)) {
          attack(card);
        } else if (canAddCard(card)) {
          addCard(card);
        }
      } else {
        // Non-attacker, non-defender: can add cards
        if (canAddCard(card)) {
          addCard(card);
        }
      }
    },
    [
      gameState,
      isMyTurn,
      isDefender,
      isAttacker,
      selectedCard,
      canDefendWith,
      canAttackWith,
      canAddCard,
      defend,
      attack,
      addCard,
      setSelectedCard,
    ]
  );

  const handleTableCardClick = useCallback(
    (card: Card) => {
      console.log('handleTableCardClick called', { card, selectedCard, isDefender, gameState: !!gameState });
      if (!gameState || !isDefender || !selectedCard) {
        console.log('Early return from handleTableCardClick', { gameState: !!gameState, isDefender, selectedCard });
        return;
      }

      const targetCard = gameState.table.undefended.find((c) => cardsEqual(c, card));
      console.log('Found targetCard:', targetCard);
      
      if (targetCard) {
        const canDefend = canDefendWith(selectedCard, targetCard);
        console.log('canDefendWith result:', canDefend, { selectedCard, targetCard, trumpSuit: gameState.trumpSuit });
        
        if (canDefend) {
          console.log('Calling defend with:', { attackCard: targetCard, defendCard: selectedCard });
          defend(targetCard, selectedCard).catch(err => console.error('Defend error:', err));
        }
      }
    },
    [gameState, isDefender, selectedCard, canDefendWith, defend]
  );

  return {
    gameState,
    selectedCard,
    error,
    isMyTurn,
    isAttacker,
    isDefender,
    canAttackWith,
    canDefendWith,
    canAddCard,
    attack,
    defend,
    addCard,
    pickUp,
    pass,
    handleCardClick,
    handleTableCardClick,
    setSelectedCard,
  };
}
