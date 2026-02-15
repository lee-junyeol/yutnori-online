import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import { YutGame } from '../src/logic/game';
import { YutResult } from '../src/logic/types';
import type { ThrowLaunchConfig, ThrowStateFrame } from '../src/types/throw';
import fs from 'fs';
import path from 'path';

const app = express();
const httpServer = createServer(app);
const defaultAllowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://junyeol.com',
  'http://junyeol.com',
];
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOrigins = allowedOrigins.length > 0 ? allowedOrigins : defaultAllowedOrigins;

const io = new Server(httpServer, {
  cors: {
    origin: corsOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 25000,
  pingTimeout: 20000,
});

const LOGS_DIR = path.join(process.cwd(), 'logs');
if (!fs.existsSync(LOGS_DIR)) {
  fs.mkdirSync(LOGS_DIR);
}

const logToRoom = (roomId: string, message: string) => {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}\n`;
  const logFile = path.join(LOGS_DIR, `${roomId}.log`);

  console.log(`[${roomId}] ${message}`);

  fs.appendFile(logFile, logMessage, (err) => {
    if (err) console.error(`Failed to write to log file for room ${roomId}:`, err);
  });
};

interface RoomData {
  game: YutGame;
  players: { socketId: string; name: string }[];
  activeThrows: Record<string, string>;
  activeThrowFrames: Record<string, ThrowStateFrame | undefined>;
  activeThrowLaunchConfigs: Record<string, ThrowLaunchConfig | undefined>;
}

interface ThrowStats {
  total: number;
  counts: Record<string, number>;
}

const defaultThrowStats = (): ThrowStats => ({
  total: 0,
  counts: {
    '-1': 0,
    '0': 0,
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  },
});

const normalizeThrowStats = (stats: Partial<ThrowStats> | null | undefined): ThrowStats => ({
  total: Number(stats?.total ?? 0),
  counts: {
    '-1': Number(stats?.counts?.['-1'] ?? 0),
    '0': Number(stats?.counts?.['0'] ?? 0),
    '1': Number(stats?.counts?.['1'] ?? 0),
    '2': Number(stats?.counts?.['2'] ?? 0),
    '3': Number(stats?.counts?.['3'] ?? 0),
    '4': Number(stats?.counts?.['4'] ?? 0),
    '5': Number(stats?.counts?.['5'] ?? 0),
  },
});

const rooms: Record<string, RoomData> = {};
const STATS_FILE = path.join(LOGS_DIR, 'global-throw-stats.json');
const loadGlobalThrowStats = (): ThrowStats => {
  try {
    if (!fs.existsSync(STATS_FILE)) {
      const initial = defaultThrowStats();
      fs.writeFileSync(STATS_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }

    const raw = fs.readFileSync(STATS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ThrowStats>;
    return normalizeThrowStats(parsed);
  } catch (error) {
    console.error('Failed to load global throw stats, using defaults:', error);
    return defaultThrowStats();
  }
};

const saveGlobalThrowStats = (stats: ThrowStats) => {
  try {
    fs.writeFileSync(STATS_FILE, JSON.stringify(stats, null, 2), 'utf-8');
  } catch (error) {
    console.error('Failed to persist global throw stats:', error);
  }
};

const globalThrowStats: ThrowStats = loadGlobalThrowStats();

const recordGlobalThrowResult = (result: number) => {
  const key = String(result);
  globalThrowStats.total += 1;
  globalThrowStats.counts[key] = (globalThrowStats.counts[key] ?? 0) + 1;
  saveGlobalThrowStats(globalThrowStats);
};

const pruneRoomPlayers = (roomId: string) => {
  const room = rooms[roomId];
  if (!room) return;

  const beforePlayerIds = room.players.map((p) => p.socketId).join(',');
  room.players = room.players.filter((player) => io.sockets.sockets.has(player.socketId));
  const afterPlayerIds = room.players.map((p) => p.socketId).join(',');
  const playersChanged = beforePlayerIds !== afterPlayerIds;

  Object.keys(room.activeThrows).forEach((throwId) => {
    if (!io.sockets.sockets.has(room.activeThrows[throwId])) {
      delete room.activeThrows[throwId];
      delete room.activeThrowFrames[throwId];
      delete room.activeThrowLaunchConfigs[throwId];
    }
  });

  if (room.players.length === 0) {
    delete rooms[roomId];
    logToRoom(roomId, 'Room deleted (no connected players).');
    return;
  }

  if (playersChanged) {
    const playerNames = room.players.map((p) => p.name);
    room.game = new YutGame(playerNames);
  }
};

const isCurrentTurnSocket = (room: RoomData, socketId: string) => {
  const turnIndex = room.game.getState().currentTurnPlayerIndex;
  return room.players[turnIndex]?.socketId === socketId;
};

const hasGameProgressed = (room: RoomData) => {
  const state = room.game.getState();
  if (state.currentTurnPlayerIndex !== 0) return true;
  if (state.throwsRemaining !== 1) return true;
  if (state.yutResults.length > 0) return true;
  return state.players.some((player) =>
    player.pieces.some((piece) => piece.currentNodeId !== 0 || piece.isFinished),
  );
};

const clearSocketActiveThrows = (room: RoomData, socketId: string) => {
  Object.keys(room.activeThrows).forEach((throwId) => {
    if (room.activeThrows[throwId] === socketId) {
      delete room.activeThrows[throwId];
      delete room.activeThrowFrames[throwId];
      delete room.activeThrowLaunchConfigs[throwId];
    }
  });
};

const removeSocketFromRoom = (socketId: string, targetRoomId?: string) => {
  const roomIds = targetRoomId ? [targetRoomId] : Object.keys(rooms);

  for (const roomId of roomIds) {
    const room = rooms[roomId];
    if (!room) continue;

    const playerIndex = room.players.findIndex((p) => p.socketId === socketId);
    if (playerIndex === -1) continue;

    clearSocketActiveThrows(room, socketId);

    room.players.splice(playerIndex, 1);
    pruneRoomPlayers(roomId);
    if (rooms[roomId]) {
      io.to(roomId).emit('game_state_update', rooms[roomId].game.getState());
    }
    break;
  }
};

const remapActiveThrowsToSocket = (room: RoomData, fromSocketId: string, toSocketId: string) => {
  Object.keys(room.activeThrows).forEach((throwId) => {
    if (room.activeThrows[throwId] === fromSocketId) {
      room.activeThrows[throwId] = toSocketId;
    }
  });
};

io.on('connection', (socket: Socket) => {
  socket.emit('global_stats_update', globalThrowStats);
  socket.on('request_global_stats', () => {
    socket.emit('global_stats_update', globalThrowStats);
  });

  socket.on('join_room', ({ roomId, playerName }: { roomId: string; playerName: string }) => {
    if (!rooms[roomId]) {
      rooms[roomId] = {
        game: new YutGame([]),
        players: [],
        activeThrows: {},
        activeThrowFrames: {},
        activeThrowLaunchConfigs: {},
      };
      logToRoom(roomId, `Room created by ${playerName}`);
    }

    const activeRoom = rooms[roomId];
    const existingPlayerIndex = activeRoom.players.findIndex((p) => p.name === playerName);
    if (existingPlayerIndex !== -1) {
      const existingSocketId = activeRoom.players[existingPlayerIndex].socketId;
      const isExistingConnected = io.sockets.sockets.has(existingSocketId);
      if (isExistingConnected) {
        socket.emit('join_error', '이미 같은 이름의 플레이어가 있습니다.');
        return;
      }

      activeRoom.players[existingPlayerIndex].socketId = socket.id;
      remapActiveThrowsToSocket(activeRoom, existingSocketId, socket.id);
      socket.join(roomId);
      socket.emit('join_success', { roomId, playerName });
      socket.emit('game_state_update', activeRoom.game.getState());
      logToRoom(roomId, `${playerName} reconnected.`);
      return;
    }

    if (activeRoom.players.length >= 4) {
      socket.emit('join_error', '방이 가득 찼습니다.');
      return;
    }
    activeRoom.players.push({ socketId: socket.id, name: playerName });

    const currentGamePlayerCount = activeRoom.game.getState().players.length;
    if (currentGamePlayerCount === 0) {
      const playerNames = activeRoom.players.map((p) => p.name);
      activeRoom.game = new YutGame(playerNames);
    } else if (currentGamePlayerCount !== activeRoom.players.length) {
      if (hasGameProgressed(activeRoom)) {
        activeRoom.players.pop();
        socket.emit('join_error', '게임이 이미 진행 중입니다.');
        return;
      }
      const playerNames = activeRoom.players.map((p) => p.name);
      activeRoom.game = new YutGame(playerNames);
    }

    socket.join(roomId);
    socket.emit('join_success', { roomId, playerName });

    io.to(roomId).emit('game_state_update', activeRoom.game.getState());
    const playerNames = activeRoom.players.map((p) => p.name);
    logToRoom(roomId, `${playerName} joined. Players: ${playerNames.join(', ')}`);
  });

  socket.on('request_room_sync', ({ roomId, playerName }: { roomId: string; playerName: string }) => {
    const room = rooms[roomId];
    if (!room) {
      socket.emit('room_sync_failed');
      return;
    }

    const playerIndex = room.players.findIndex((p) => p.name === playerName);
    if (playerIndex !== -1) {
      const previousSocketId = room.players[playerIndex].socketId;
      room.players[playerIndex].socketId = socket.id;
      remapActiveThrowsToSocket(room, previousSocketId, socket.id);
      socket.join(roomId);
      socket.emit('join_success', { roomId, playerName });
      socket.emit('game_state_update', room.game.getState());

      Object.keys(room.activeThrows).forEach((throwId) => {
        const frame = room.activeThrowFrames[throwId];
        const throwerSocketId = room.activeThrows[throwId];
        const launchConfig = room.activeThrowLaunchConfigs[throwId];
        if (!throwerSocketId) return;
        const throwerIndex = room.players.findIndex((p) => p.socketId === throwerSocketId);
        if (throwerIndex === -1) return;
        if (launchConfig) {
          socket.emit('throw_started', { throwId, playerIndex: throwerIndex, launchConfig });
        }
        if (frame) {
          socket.emit('throw_frame', { throwId, playerIndex: throwerIndex, frame });
        }
      });
      return;
    }

    if (room.players.length >= 4) {
      socket.emit('join_error', '방이 가득 찼습니다.');
      return;
    }

    socket.emit('room_sync_failed');
  });

  socket.on('start_throw', ({ roomId, throwId, launchConfig }: { roomId: string; throwId: string; launchConfig: ThrowLaunchConfig }) => {
    const room = rooms[roomId];
    if (!room) return;
    if (!isCurrentTurnSocket(room, socket.id)) return;

    const playerIndex = room.players.findIndex((p) => p.socketId === socket.id);
    if (playerIndex === -1) {
      return;
    }

    room.activeThrows[throwId] = socket.id;
    room.activeThrowFrames[throwId] = undefined;
    room.activeThrowLaunchConfigs[throwId] = launchConfig;
    socket.to(roomId).emit('throw_started', { throwId, playerIndex, launchConfig });
  });

  socket.on('submit_throw_frame', ({ roomId, throwId, frame }: { roomId: string; throwId: string; frame: ThrowStateFrame }) => {
    const room = rooms[roomId];
    if (!room) return;
    if (room.activeThrows[throwId] !== socket.id) return;

    const playerIndex = room.players.findIndex((p) => p.socketId === socket.id);
    if (playerIndex === -1) return;

    room.activeThrowFrames[throwId] = frame;
    socket.to(roomId).emit('throw_frame', { throwId, playerIndex, frame });
  });

  socket.on('submit_throw_result', ({ roomId, result, throwId, finalFrame }: { roomId: string; result: number; throwId: string; finalFrame?: ThrowStateFrame }) => {
    const room = rooms[roomId];
    if (!room) return;
    if (!isCurrentTurnSocket(room, socket.id)) {
      return;
    }

    if (!Object.values(YutResult).includes(result as any)) {
      return;
    }

    try {
      const throwerIndex = room.game.getState().currentTurnPlayerIndex;
      room.game.applyThrowResult(result);
      recordGlobalThrowResult(result);
      io.to(roomId).emit('throw_result', { throwId, result, playerIndex: throwerIndex, finalFrame });
      io.to(roomId).emit('game_state_update', room.game.getState());
      io.emit('global_stats_update', globalThrowStats);
      delete room.activeThrows[throwId];
      delete room.activeThrowFrames[throwId];
      delete room.activeThrowLaunchConfigs[throwId];
    } catch (e) {
      logToRoom(roomId, `Error applying throw result: ${e}`);
    }
  });

  socket.on('move_piece', ({ roomId, playerIndex, pieceIndex, yutResultIndex }: { roomId: string; playerIndex: number; pieceIndex: number; yutResultIndex: number }) => {
    const room = rooms[roomId];
    if (!room) return;

    const success = room.game.movePiece(playerIndex, pieceIndex, yutResultIndex);
    if (success) {
      io.to(roomId).emit('game_state_update', room.game.getState());
    }
  });

  socket.on('reset_game', ({ roomId }: { roomId: string }) => {
    const room = rooms[roomId];
    if (!room) return;

    room.game.resetBoard();
    io.to(roomId).emit('game_state_update', room.game.getState());
  });

  socket.on('leave_room', ({ roomId }: { roomId?: string }) => {
    removeSocketFromRoom(socket.id, roomId);
  });

  socket.on('disconnect', () => {
    for (const roomId of Object.keys(rooms)) {
      const room = rooms[roomId];
      if (!room) continue;
      const playerIndex = room.players.findIndex((p) => p.socketId === socket.id);
      if (playerIndex === -1) continue;
      clearSocketActiveThrows(room, socket.id);
      break;
    }
  });
});

const PORT = 3001;
setInterval(() => {
  for (const roomId of Object.keys(rooms)) {
    const room = rooms[roomId];
    if (!room) continue;
    io.to(roomId).emit('game_state_update', room.game.getState());
  }
}, 2000);

httpServer.listen(PORT, () => {
  console.log(`Allowed CORS origins: ${corsOrigins.join(', ')}`);
  console.log(`Server running on port ${PORT}`);
});
