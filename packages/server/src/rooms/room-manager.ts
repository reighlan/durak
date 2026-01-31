import type {
  GameConfig,
  RoomInfo,
  RoomState,
  RoomPlayer,
  AIDifficulty,
} from '@durak/shared';

export interface Room {
  id: string;
  name: string;
  hostId: string;
  players: Map<string, RoomPlayer>;
  config: GameConfig;
  status: 'waiting' | 'playing' | 'finished';
  gameId: string | null;
}

const DEFAULT_GAME_CONFIG: GameConfig = {
  variant: 'classic',
  maxPlayers: 6,
  minPlayers: 2,
  initialHandSize: 6,
  maxTableCards: 6,
};

export class RoomManager {
  private rooms: Map<string, Room> = new Map();
  private playerToRoom: Map<string, string> = new Map();
  private aiCounter = 0;

  createRoom(
    hostId: string,
    hostName: string,
    roomName: string,
    config?: Partial<GameConfig>
  ): Room {
    const roomId = this.generateRoomId();
    const room: Room = {
      id: roomId,
      name: roomName,
      hostId,
      players: new Map(),
      config: { ...DEFAULT_GAME_CONFIG, ...config },
      status: 'waiting',
      gameId: null,
    };

    // Add host as first player (host is always ready)
    room.players.set(hostId, {
      id: hostId,
      name: hostName,
      isHost: true,
      isReady: true,
      isAI: false,
    });

    this.rooms.set(roomId, room);
    this.playerToRoom.set(hostId, roomId);

    return room;
  }

  joinRoom(roomId: string, playerId: string, playerName: string): Room | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (room.status !== 'waiting') return null;
    if (room.players.size >= room.config.maxPlayers) return null;
    if (room.players.has(playerId)) return room; // Already in room

    room.players.set(playerId, {
      id: playerId,
      name: playerName,
      isHost: false,
      isReady: false,
      isAI: false,
    });

    this.playerToRoom.set(playerId, roomId);
    return room;
  }

  leaveRoom(playerId: string): { room: Room; wasHost: boolean } | null {
    const roomId = this.playerToRoom.get(playerId);
    if (!roomId) return null;

    const room = this.rooms.get(roomId);
    if (!room) return null;

    const wasHost = room.hostId === playerId;
    room.players.delete(playerId);
    this.playerToRoom.delete(playerId);

    // If room is empty, delete it
    if (room.players.size === 0) {
      this.rooms.delete(roomId);
      return { room, wasHost };
    }

    // If host left, assign new host
    if (wasHost) {
      const humanPlayers = Array.from(room.players.values()).filter(p => !p.isAI);
      if (humanPlayers.length > 0) {
        const newHost = humanPlayers[0];
        room.hostId = newHost.id;
        room.players.set(newHost.id, { ...newHost, isHost: true });
      }
    }

    return { room, wasHost };
  }

  addAI(roomId: string, difficulty: AIDifficulty): RoomPlayer | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (room.status !== 'waiting') return null;
    if (room.players.size >= room.config.maxPlayers) return null;

    this.aiCounter++;
    const aiId = `ai-${this.aiCounter}`;
    const aiPlayer: RoomPlayer = {
      id: aiId,
      name: `Bot ${this.aiCounter} (${difficulty})`,
      isHost: false,
      isReady: true, // AI is always ready
      isAI: true,
      aiDifficulty: difficulty,
    };

    room.players.set(aiId, aiPlayer);
    return aiPlayer;
  }

  removePlayer(roomId: string, playerId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (!room.players.has(playerId)) return false;

    room.players.delete(playerId);
    this.playerToRoom.delete(playerId);
    return true;
  }

  setPlayerReady(playerId: string, isReady: boolean): Room | null {
    const roomId = this.playerToRoom.get(playerId);
    if (!roomId) return null;

    const room = this.rooms.get(roomId);
    if (!room) return null;

    const player = room.players.get(playerId);
    if (!player) return null;

    room.players.set(playerId, { ...player, isReady });
    return room;
  }

  canStartGame(roomId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    if (room.status !== 'waiting') return false;
    if (room.players.size < room.config.minPlayers) return false;

    // All non-AI players must be ready
    const allReady = Array.from(room.players.values()).every(p => p.isReady || p.isAI);
    return allReady;
  }

  setRoomStatus(roomId: string, status: 'waiting' | 'playing' | 'finished'): void {
    const room = this.rooms.get(roomId);
    if (room) {
      room.status = status;
    }
  }

  setGameId(roomId: string, gameId: string): void {
    const room = this.rooms.get(roomId);
    if (room) {
      room.gameId = gameId;
    }
  }

  getRoom(roomId: string): Room | null {
    return this.rooms.get(roomId) ?? null;
  }

  getRoomByPlayerId(playerId: string): Room | null {
    const roomId = this.playerToRoom.get(playerId);
    if (!roomId) return null;
    return this.rooms.get(roomId) ?? null;
  }

  listRooms(): RoomInfo[] {
    return Array.from(this.rooms.values()).map(room => ({
      id: room.id,
      name: room.name,
      hostId: room.hostId,
      playerCount: room.players.size,
      maxPlayers: room.config.maxPlayers,
      config: room.config,
      status: room.status,
    }));
  }

  toRoomState(room: Room): RoomState {
    return {
      id: room.id,
      name: room.name,
      hostId: room.hostId,
      players: Array.from(room.players.values()),
      config: room.config,
      status: room.status,
    };
  }

  private generateRoomId(): string {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }
}

export const roomManager = new RoomManager();
