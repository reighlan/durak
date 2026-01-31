import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@durak/shared';
import { roomManager } from '../rooms/room-manager.js';
import { gameManager } from '../game/game-manager.js';
import type { GameSessionPlayer } from '../game/game-session.js';
import { v4 as uuidv4 } from 'uuid';

type TypedServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

export function createSocketServer(httpServer: HttpServer): TypedServer {
  const io: TypedServer = new Server(httpServer, {
    cors: {
      origin: ['http://localhost:5173', 'http://localhost:3000'],
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket: TypedSocket) => {
    console.log(`Client connected: ${socket.id}`);

    // Generate player ID on connection
    socket.data.playerId = uuidv4();
    socket.data.roomId = null;

    // Lobby events
    socket.on('lobby:create', (data, callback) => {
      const { playerName, roomName, config } = data;
      socket.data.playerName = playerName;

      const room = roomManager.createRoom(
        socket.data.playerId,
        playerName,
        roomName,
        config
      );

      socket.data.roomId = room.id;
      socket.join(room.id);

      callback({ success: true, roomId: room.id, playerId: socket.data.playerId });

      // Broadcast updated room list
      io.emit('lobby:roomList', roomManager.listRooms());

      // Send room state to creator
      socket.emit('lobby:roomState', roomManager.toRoomState(room));
    });

    socket.on('lobby:join', (data, callback) => {
      const { playerName, roomId } = data;
      socket.data.playerName = playerName;

      const room = roomManager.joinRoom(roomId, socket.data.playerId, playerName);

      if (!room) {
        callback({ success: false, error: 'Could not join room' });
        return;
      }

      socket.data.roomId = room.id;
      socket.join(room.id);

      callback({ success: true, playerId: socket.data.playerId });

      // Notify room members
      const player = room.players.get(socket.data.playerId);
      if (player) {
        socket.to(room.id).emit('lobby:playerJoined', player);
      }

      // Send full room state to joiner
      socket.emit('lobby:roomState', roomManager.toRoomState(room));

      // Broadcast updated room list
      io.emit('lobby:roomList', roomManager.listRooms());
    });

    socket.on('lobby:leave', () => {
      handleLeaveRoom(socket, io);
    });

    socket.on('lobby:list', (callback) => {
      callback(roomManager.listRooms());
    });

    socket.on('lobby:ready', (isReady) => {
      const room = roomManager.setPlayerReady(socket.data.playerId, isReady);
      if (room) {
        io.to(room.id).emit('lobby:playerReady', socket.data.playerId, isReady);
      }
    });

    socket.on('lobby:addAI', (difficulty, callback) => {
      const roomId = socket.data.roomId;
      if (!roomId) {
        callback({ success: false, error: 'Not in a room' });
        return;
      }

      const room = roomManager.getRoom(roomId);
      if (!room || room.hostId !== socket.data.playerId) {
        callback({ success: false, error: 'Only host can add AI' });
        return;
      }

      const aiPlayer = roomManager.addAI(roomId, difficulty);
      if (!aiPlayer) {
        callback({ success: false, error: 'Could not add AI' });
        return;
      }

      callback({ success: true });
      io.to(roomId).emit('lobby:playerJoined', aiPlayer);
      io.to(roomId).emit('lobby:roomState', roomManager.toRoomState(room));
      io.emit('lobby:roomList', roomManager.listRooms());
    });

    socket.on('lobby:removePlayer', (playerId, callback) => {
      const roomId = socket.data.roomId;
      if (!roomId) {
        callback({ success: false, error: 'Not in a room' });
        return;
      }

      const room = roomManager.getRoom(roomId);
      if (!room || room.hostId !== socket.data.playerId) {
        callback({ success: false, error: 'Only host can remove players' });
        return;
      }

      if (roomManager.removePlayer(roomId, playerId)) {
        callback({ success: true });
        io.to(roomId).emit('lobby:playerLeft', playerId);
        io.to(roomId).emit('lobby:roomState', roomManager.toRoomState(room));
        io.emit('lobby:roomList', roomManager.listRooms());
      } else {
        callback({ success: false, error: 'Could not remove player' });
      }
    });

    socket.on('lobby:startGame', (callback) => {
      const roomId = socket.data.roomId;
      if (!roomId) {
        callback({ success: false, error: 'Not in a room' });
        return;
      }

      const room = roomManager.getRoom(roomId);
      if (!room) {
        callback({ success: false, error: 'Room not found' });
        return;
      }

      if (room.hostId !== socket.data.playerId) {
        callback({ success: false, error: 'Only host can start game' });
        return;
      }

      if (!roomManager.canStartGame(roomId)) {
        callback({ success: false, error: 'Not all players are ready' });
        return;
      }

      // Create game session
      const players: GameSessionPlayer[] = Array.from(room.players.values()).map(p => ({
        id: p.id,
        name: p.name,
        isAI: p.isAI,
        aiDifficulty: p.aiDifficulty,
        isConnected: true,
      }));

      const session = gameManager.createGame(
        room.config,
        players,
        // On state change
        (state) => {
          // Send updated state to all players
          for (const player of state.players) {
            const playerSocket = getSocketByPlayerId(io, player.id);
            if (playerSocket) {
              const clientState = session.getClientState(player.id);
              playerSocket.emit('game:state', clientState);
            }
          }

          // Check for game end
          if (state.phase === 'finished') {
            const durakId = session.getDurak();
            io.to(roomId).emit('game:ended', {
              winnerId: state.winner,
              durakId: durakId ?? '',
            });
            roomManager.setRoomStatus(roomId, 'finished');
          }
        },
        // On AI action
        (_playerId, _action) => {
          // AI action applied, state change handler will broadcast
        }
      );

      roomManager.setRoomStatus(roomId, 'playing');
      roomManager.setGameId(roomId, session.id);

      callback({ success: true });

      // Notify all players
      io.to(roomId).emit('lobby:gameStarting');

      // Send initial state to all players
      const state = session.getState();
      for (const player of state.players) {
        const playerSocket = getSocketByPlayerId(io, player.id);
        if (playerSocket) {
          const clientState = session.getClientState(player.id);
          playerSocket.emit('game:state', clientState);
        }
      }

      io.emit('lobby:roomList', roomManager.listRooms());
    });

    // Game events
    socket.on('game:action', (action, callback) => {
      const roomId = socket.data.roomId;
      if (!roomId) {
        callback({ success: false, error: 'Not in a room' });
        return;
      }

      const room = roomManager.getRoom(roomId);
      if (!room || !room.gameId) {
        callback({ success: false, error: 'No active game' });
        return;
      }

      // Ensure action is from this player
      if (action.playerId !== socket.data.playerId) {
        callback({ success: false, error: 'Invalid player' });
        return;
      }

      const result = gameManager.applyAction(room.gameId, action);
      callback(result);
    });

    socket.on('game:getState', (callback) => {
      const session = gameManager.getSessionByPlayerId(socket.data.playerId);
      if (!session) {
        callback(null);
        return;
      }
      callback(session.getClientState(socket.data.playerId));
    });

    // Reconnection
    socket.on('player:reconnect', (data, callback) => {
      const { playerId, roomId } = data;

      const room = roomManager.getRoom(roomId);
      if (!room || !room.players.has(playerId)) {
        callback({ success: false, error: 'Invalid reconnection' });
        return;
      }

      // Update socket data
      socket.data.playerId = playerId;
      socket.data.roomId = roomId;
      socket.join(roomId);

      // Mark player as connected
      gameManager.setPlayerConnected(playerId, true);

      callback({ success: true });

      // Send current state
      const session = gameManager.getSessionByPlayerId(playerId);
      if (session) {
        socket.emit('game:state', session.getClientState(playerId));
      } else {
        socket.emit('lobby:roomState', roomManager.toRoomState(room));
      }

      // Notify others
      socket.to(roomId).emit('player:reconnected', playerId);
    });

    // Disconnect
    socket.on('disconnect', () => {
      console.log(`Client disconnected: ${socket.id}`);

      // Mark player as disconnected in game
      gameManager.setPlayerConnected(socket.data.playerId, false);

      // Notify room
      if (socket.data.roomId) {
        socket.to(socket.data.roomId).emit('player:disconnected', socket.data.playerId);
      }

      // Handle leaving room after timeout
      // (Allow reconnection within a time window)
      setTimeout(() => {
        const session = gameManager.getSessionByPlayerId(socket.data.playerId);
        if (session) {
          // Don't remove from game mid-play
          return;
        }
        handleLeaveRoom(socket, io);
      }, 30000); // 30 second grace period
    });
  });

  return io;
}

function handleLeaveRoom(socket: TypedSocket, io: TypedServer): void {
  if (!socket.data.roomId) return;

  const result = roomManager.leaveRoom(socket.data.playerId);
  if (result) {
    socket.leave(result.room.id);
    io.to(result.room.id).emit('lobby:playerLeft', socket.data.playerId);

    if (result.room.players.size > 0) {
      io.to(result.room.id).emit('lobby:roomState', roomManager.toRoomState(result.room));
    }

    io.emit('lobby:roomList', roomManager.listRooms());
  }

  socket.data.roomId = null;
}

function getSocketByPlayerId(io: TypedServer, playerId: string): TypedSocket | null {
  for (const [, socket] of io.sockets.sockets) {
    if (socket.data.playerId === playerId) {
      return socket;
    }
  }
  return null;
}
