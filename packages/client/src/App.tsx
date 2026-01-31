import { useState, useEffect } from 'react';
import { useSocket } from './hooks/useSocket';
import { useLobbyStore } from './store/lobby-store';
import { useGameStore } from './store/game-store';
import { RoomList } from './components/lobby/RoomList';
import { CreateRoom } from './components/lobby/CreateRoom';
import { RoomLobby } from './components/lobby/RoomLobby';
import { GameBoard } from './components/game/GameBoard';

type Screen = 'list' | 'create' | 'lobby' | 'game';

function App() {
  const [screen, setScreen] = useState<Screen>('list');
  useSocket();

  const currentRoom = useLobbyStore((s) => s.currentRoom);
  const gameState = useGameStore((s) => s.gameState);

  // Auto-transition to game when game starts
  useEffect(() => {
    if (gameState && screen === 'lobby') {
      setScreen('game');
    }
  }, [gameState, screen]);

  // Auto-transition to lobby when joining room
  useEffect(() => {
    if (currentRoom && screen === 'list') {
      setScreen('lobby');
    }
  }, [currentRoom, screen]);

  return (
    <div className="min-h-screen bg-felt">
      {screen === 'list' && (
        <RoomList
          onJoinRoom={() => setScreen('lobby')}
          onCreateRoom={() => setScreen('create')}
        />
      )}

      {screen === 'create' && (
        <CreateRoom
          onRoomCreated={() => setScreen('lobby')}
          onCancel={() => setScreen('list')}
        />
      )}

      {screen === 'lobby' && (
        <RoomLobby
          onLeave={() => setScreen('list')}
          onGameStart={() => setScreen('game')}
        />
      )}

      {screen === 'game' && <GameBoard />}
    </div>
  );
}

export default App;
