import { create } from 'zustand';
import { YutGame } from '../logic/game';
import { YutResult, type GameState } from '../logic/types';
import { io, Socket } from 'socket.io-client';
import type { ThrowLaunchConfig, ThrowStateFrame } from '../types/throw';
import { captureEvent, identifyUser, resetUser } from '../lib/posthog';

const SESSION_STORAGE_KEY = 'yutnori_session_v1';

const loadStoredSession = (): { roomId: string | null; playerName: string | null } => {
  if (typeof window === 'undefined') {
    return { roomId: null, playerName: null };
  }
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return { roomId: null, playerName: null };
    const parsed = JSON.parse(raw) as { roomId?: string; playerName?: string };
    return {
      roomId: parsed.roomId ?? null,
      playerName: parsed.playerName ?? null,
    };
  } catch {
    return { roomId: null, playerName: null };
  }
};

const saveSession = (roomId: string, playerName: string) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ roomId, playerName }));
  } catch {
    // Ignore storage failures.
  }
};

const clearSession = () => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
};

type ThrowStats = {
  total: number;
  counts: Record<string, number>;
};

const EMPTY_THROW_STATS: ThrowStats = {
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
};

interface GameStore {
  game: YutGame;
  gameState: GameState;
  socket: Socket | null;
  roomId: string | null;
  playerName: string | null;
  isSocketConnected: boolean;
  joinError: string | null;
  lastThrow: { result: YutResult; timestamp: number; playerIndex: number; throwId: string; finalFrame?: ThrowStateFrame } | null;
  incomingThrow: { throwId: string; playerIndex: number; launchConfig: ThrowLaunchConfig; timestamp: number } | null;
  remoteThrowFrame: { throwId: string; playerIndex: number; frame: ThrowStateFrame; timestamp: number } | null;
  throwStats: ThrowStats;

  connectToServer: () => void;
  joinRoom: (roomId: string, playerName: string) => void;
  requestRoomSync: () => void;
  clearJoinError: () => void;

  initGame: (playerNames: string[]) => void;

  startThrow: (throwId: string, launchConfig: ThrowLaunchConfig) => void;
  submitThrowFrame: (throwId: string, frame: ThrowStateFrame) => void;
  submitThrowResult: (result: YutResult, throwId: string, finalFrame?: ThrowStateFrame) => void;
  movePiece: (playerIndex: number, pieceIndex: number, yutResultIndex: number) => void;
  resetGame: () => void;
  leaveRoom: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  ...loadStoredSession(),
  game: new YutGame([]),
  gameState: new YutGame([]).getState(),
  socket: null,
  isSocketConnected: false,
  joinError: null,
  lastThrow: null,
  incomingThrow: null,
  remoteThrowFrame: null,
  throwStats: EMPTY_THROW_STATS,

  connectToServer: () => {
    if (get().socket) return;

    const isProd = import.meta.env.PROD;
    const SERVER_URL = isProd ? undefined : 'http://localhost:3001';

    const socket = io(SERVER_URL, {
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });

    socket.on('connect', () => {
      socket.emit('request_global_stats');
      const { roomId, playerName } = get();
      if (roomId && playerName) {
        socket.emit('request_room_sync', { roomId, playerName });
      }
      captureEvent('socket_connected', { socket_id: socket.id });
      set({ isSocketConnected: true });
    });

    socket.on('disconnect', () => {
      captureEvent('socket_disconnected');
      set({ isSocketConnected: false });
    });

    socket.on('game_state_update', (newState: GameState) => {
      set({ gameState: newState });
    });

    socket.on('join_error', (message: string) => {
      captureEvent('room_join_failed', { reason: message });
      set({ joinError: message });
    });
    socket.on('join_success', ({ roomId, playerName }: { roomId: string; playerName: string }) => {
      saveSession(roomId, playerName);
      identifyUser(`${roomId}:${playerName}`, { room_id: roomId, player_name: playerName });
      captureEvent('room_joined', { room_id: roomId });
      set({ roomId, playerName, joinError: null });
    });
    socket.on('room_sync_failed', () => {
      clearSession();
      set({
        roomId: null,
        playerName: null,
        joinError: null,
        game: new YutGame([]),
        gameState: new YutGame([]).getState(),
      });
    });

    socket.on('throw_started', (payload: { throwId: string; playerIndex: number; launchConfig: ThrowLaunchConfig }) => {
      set({
        incomingThrow: {
          ...payload,
          timestamp: Date.now(),
        },
        remoteThrowFrame: null,
      });
    });

    socket.on('throw_frame', (payload: { throwId: string; playerIndex: number; frame: ThrowStateFrame }) => {
      set({
        remoteThrowFrame: {
          ...payload,
          timestamp: Date.now(),
        },
      });
    });

    socket.on('throw_result', (payload: { throwId: string; result: YutResult; playerIndex: number; finalFrame?: ThrowStateFrame }) => {
      captureEvent('throw_result_received', {
        throw_id: payload.throwId,
        result: payload.result,
        player_index: payload.playerIndex,
      });
      set({
        lastThrow: { ...payload, timestamp: Date.now() },
        incomingThrow: null,
        remoteThrowFrame: payload.finalFrame
          ? {
              throwId: payload.throwId,
              playerIndex: payload.playerIndex,
              frame: payload.finalFrame,
              timestamp: Date.now(),
            }
          : null,
      });
    });

    socket.on('global_stats_update', (stats: ThrowStats) => {
      set({
        throwStats: {
          total: Number(stats.total ?? 0),
          counts: {
            '-1': Number(stats.counts?.['-1'] ?? 0),
            '0': Number(stats.counts?.['0'] ?? 0),
            '1': Number(stats.counts?.['1'] ?? 0),
            '2': Number(stats.counts?.['2'] ?? 0),
            '3': Number(stats.counts?.['3'] ?? 0),
            '4': Number(stats.counts?.['4'] ?? 0),
            '5': Number(stats.counts?.['5'] ?? 0),
          },
        },
      });
    });

    set({ socket, isSocketConnected: socket.connected });
  },

  joinRoom: (roomId, playerName) => {
    const { socket } = get();
    if (socket) {
      if (socket.connected) {
        socket.emit('join_room', { roomId, playerName });
      } else {
        socket.once('connect', () => {
          socket.emit('join_room', { roomId, playerName });
        });
      }

      set({ joinError: null });
      return;
    }

    const localPlayers = [playerName, 'Guest'];
    const newGame = new YutGame(localPlayers);
    set({
      game: newGame,
      gameState: newGame.getState(),
      roomId,
      playerName,
      joinError: null,
    });
  },

  requestRoomSync: () => {
    const { socket, roomId, playerName } = get();
    if (!socket || !socket.connected || !roomId || !playerName) return;
    socket.emit('request_room_sync', { roomId, playerName });
  },

  clearJoinError: () => set({ joinError: null }),

  initGame: (playerNames) => {
    const newGame = new YutGame(playerNames);
    set({ game: newGame, gameState: newGame.getState() });
  },

  startThrow: (throwId, launchConfig) => {
    const { socket, roomId } = get();
    if (socket && socket.connected && roomId) {
      captureEvent('throw_started', { room_id: roomId, throw_id: throwId });
      socket.emit('start_throw', { roomId, throwId, launchConfig });
    }
  },

  submitThrowFrame: (throwId, frame) => {
    const { socket, roomId } = get();
    if (socket && socket.connected && roomId) {
      socket.emit('submit_throw_frame', { roomId, throwId, frame });
    }
  },

  submitThrowResult: (result, throwId, finalFrame) => {
    const { socket, roomId, game } = get();
    if (socket && socket.connected && roomId) {
      captureEvent('throw_result_submitted', { room_id: roomId, throw_id: throwId, result });
      socket.emit('submit_throw_result', { roomId, result, throwId, finalFrame });
    } else {
      try {
        const playerIndex = game.getState().currentTurnPlayerIndex;
        game.applyThrowResult(result);
        set({
          gameState: { ...game.getState() },
          lastThrow: { result, timestamp: Date.now(), playerIndex, throwId, finalFrame },
        });
      } catch (e) {
        console.error(e);
      }
    }
  },

  movePiece: (playerIndex, pieceIndex, yutResultIndex) => {
    const { socket, roomId, game } = get();
    if (socket && socket.connected && roomId) {
      captureEvent('piece_move_submitted', { room_id: roomId, player_index: playerIndex, piece_index: pieceIndex, yut_result_index: yutResultIndex });
      socket.emit('move_piece', { roomId, playerIndex, pieceIndex, yutResultIndex });
    } else {
      const success = game.movePiece(playerIndex, pieceIndex, yutResultIndex);
      if (success) {
        set({ gameState: { ...game.getState() } });
      }
    }
  },

  resetGame: () => {
    const { socket, roomId, game } = get();
    if (socket && socket.connected && roomId) {
      captureEvent('game_reset_requested', { room_id: roomId });
      socket.emit('reset_game', { roomId });
    } else {
      const playerNames = game.getState().players.map((p) => p.name);
      const newGame = new YutGame(playerNames);
      set({ game: newGame, gameState: newGame.getState() });
    }
  },

  leaveRoom: () => {
    const { socket, roomId } = get();
    if (socket && socket.connected && roomId) {
      captureEvent('room_left', { room_id: roomId });
      resetUser();
      socket.emit('leave_room', { roomId });
    }
  },
}));
