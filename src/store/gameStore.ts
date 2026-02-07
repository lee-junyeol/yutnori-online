import { create } from 'zustand';
import { YutGame } from '../logic/game';
import { YutResult, type GameState } from '../logic/types';
import { io, Socket } from 'socket.io-client';

interface GameStore {
    game: YutGame;
    gameState: GameState;
    socket: Socket | null;
    roomId: string | null;
    playerName: string | null;
    lastThrow: { result: YutResult; timestamp: number } | null;

    // Actions
    connectToServer: () => void;
    joinRoom: (roomId: string, playerName: string) => void;

    // Local Actions (Legacy/Offline)
    initGame: (playerNames: string[]) => void;

    // Network Actions
    throwYut: () => void;
    movePiece: (playerIndex: number, pieceIndex: number, yutResultIndex: number) => void;
    resetGame: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
    game: new YutGame(['Player 1', 'Player 2']),
    gameState: new YutGame(['Player 1', 'Player 2']).getState(),
    socket: null,
    roomId: null,
    playerName: null,
    lastThrow: null,

    connectToServer: () => {
        if (get().socket) return;

        // Vite 환경변수를 활용한 자동 전환
        const isProd = import.meta.env.PROD; // 배포 모드면 true

        // 배포 시 undefined를 넘기면 자동으로 현재 도메인(window.location)을 사용합니다.
        // 개발 시에는 명시적으로 로컬 서버 주소를 사용합니다.
        const SERVER_URL = isProd ? undefined : 'http://localhost:3001';

        const socket = io(SERVER_URL, {
            path: '/socket.io/', // 중요: Nginx 설정과 맞춰줍니다.
            transports: ['websocket', 'polling'], // 연결 방식 지정
            withCredentials: true,
        });

        socket.on('connect', () => {
            console.log('Connected to server');
        });

        socket.on('game_state_update', (newState: GameState) => {
            // Update local state from server
            set({ gameState: newState });
        });

        socket.on('throw_result', (result: YutResult) => {
            // Update lastThrow to trigger animation in UI
            console.log('Received throw_result:', result);
            set({ lastThrow: { result, timestamp: Date.now() } });
        });

        set({ socket });
    },

    joinRoom: (roomId, playerName) => {
        const { socket } = get();
        if (!socket) return;

        socket.emit('join_room', { roomId, playerName });
        set({ roomId, playerName });
    },

    initGame: (playerNames) => {
        const newGame = new YutGame(playerNames);
        set({ game: newGame, gameState: newGame.getState() });
    },

    throwYut: () => {
        const { socket, roomId, game } = get();
        if (socket && roomId) {
            socket.emit('throw_yut', { roomId });
        } else {
            // Offline fallback
            try {
                const result = game.throwYut();
                set({
                    gameState: { ...game.getState() },
                    lastThrow: { result, timestamp: Date.now() }
                });
            } catch (e) {
                console.error(e);
            }
        }
    },

    movePiece: (playerIndex, pieceIndex, yutResultIndex) => {
        const { socket, roomId, game } = get();
        if (socket && roomId) {
            socket.emit('move_piece', { roomId, playerIndex, pieceIndex, yutResultIndex });
        } else {
            // Offline fallback
            const success = game.movePiece(playerIndex, pieceIndex, yutResultIndex);
            if (success) {
                set({ gameState: { ...game.getState() } });
            }
        }
    },

    resetGame: () => {
        const { socket, roomId, game } = get();
        if (socket && roomId) {
            socket.emit('reset_game', { roomId });
        } else {
            const playerNames = game.getState().players.map(p => p.name);
            const newGame = new YutGame(playerNames);
            set({ game: newGame, gameState: newGame.getState() });
        }
    },
}));
