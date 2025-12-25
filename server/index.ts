import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import { YutGame } from '../src/logic/game';
import fs from 'fs';
import path from 'path';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: [
            "http://localhost:5173",
            // Production domains are handled by Nginx/Same-origin, 
            // or you can add them dynamically if needed.
            // For now, we rely on same-origin or Nginx proxying.
        ],
        methods: ["GET", "POST"],
        credentials: true
    }
});

// Ensure logs directory exists
const LOGS_DIR = path.join(process.cwd(), 'logs');
if (!fs.existsSync(LOGS_DIR)) {
    fs.mkdirSync(LOGS_DIR);
}

const logToRoom = (roomId: string, message: string) => {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${message}\n`;
    const logFile = path.join(LOGS_DIR, `${roomId}.log`);

    console.log(`[${roomId}] ${message}`); // Also log to console

    fs.appendFile(logFile, logMessage, (err) => {
        if (err) console.error(`Failed to write to log file for room ${roomId}:`, err);
    });
};

interface RoomData {
    game: YutGame;
    players: { socketId: string; name: string }[];
}

const rooms: Record<string, RoomData> = {};

io.on('connection', (socket: Socket) => {
    console.log('Client connected:', socket.id);

    socket.on('join_room', ({ roomId, playerName }: { roomId: string; playerName: string }) => {
        if (!rooms[roomId]) {
            rooms[roomId] = {
                game: new YutGame([]),
                players: []
            };
            logToRoom(roomId, `Room created by ${playerName}`);
        }

        const room = rooms[roomId];

        // Check for duplicate name
        const existingPlayerIndex = room.players.findIndex(p => p.name === playerName);
        if (existingPlayerIndex !== -1) {
            logToRoom(roomId, `Player ${playerName} reconnected/replaced (Socket: ${socket.id})`);
            room.players[existingPlayerIndex].socketId = socket.id;
        } else {
            if (room.players.length >= 4) {
                socket.emit('error', 'Room is full');
                return;
            }
            room.players.push({ socketId: socket.id, name: playerName });
        }

        socket.join(roomId);

        const playerNames = room.players.map(p => p.name);
        // Only reset if it's a new game or we want to force sync?
        // For now, we are resetting on join as per original logic, but maybe we should change this later.
        // To persist state, we should check if game already exists and has started.
        // But for now, let's just log it.

        // room.game = new YutGame(playerNames); // CAUTION: This resets the game!
        // If we want to support late join without reset, we should only init if empty?
        // But the original code did `room.game = new YutGame(playerNames)`.
        // Let's keep it for now but log it.

        // Actually, to support "reconnect" properly without reset, we should check if game exists.
        // But the user didn't ask to fix that logic yet, just logging.
        // I will keep the logic as is but add logging.

        room.game = new YutGame(playerNames);

        io.to(roomId).emit('game_state_update', room.game.getState());
        logToRoom(roomId, `${playerName} joined. Players: ${playerNames.join(', ')}`);
    });

    socket.on('throw_yut', ({ roomId }: { roomId: string }) => {
        const room = rooms[roomId];
        if (!room) return;

        try {
            const result = room.game.throwYut();
            io.to(roomId).emit('throw_result', result);
            io.to(roomId).emit('game_state_update', room.game.getState());

            const currentPlayerName = room.players[room.game.getState().currentTurnPlayerIndex]?.name || 'Unknown';
            logToRoom(roomId, `${currentPlayerName} threw Yut: ${JSON.stringify(result)}`);
        } catch (e) {
            console.error(e);
            logToRoom(roomId, `Error throwing Yut: ${e}`);
        }
    });

    socket.on('move_piece', ({ roomId, playerIndex, pieceIndex, yutResultIndex }: { roomId: string; playerIndex: number; pieceIndex: number; yutResultIndex: number }) => {
        const room = rooms[roomId];
        if (!room) return;

        const playerName = room.players[playerIndex]?.name || `Player ${playerIndex}`;
        const success = room.game.movePiece(playerIndex, pieceIndex, yutResultIndex);
        if (success) {
            io.to(roomId).emit('game_state_update', room.game.getState());
            logToRoom(roomId, `${playerName} moved piece ${pieceIndex} using result index ${yutResultIndex}`);
        } else {
            logToRoom(roomId, `${playerName} failed to move piece ${pieceIndex} using result index ${yutResultIndex}`);
        }
    });

    socket.on('reset_game', ({ roomId }: { roomId: string }) => {
        const room = rooms[roomId];
        if (!room) return;

        room.game.resetBoard();
        io.to(roomId).emit('game_state_update', room.game.getState());
        logToRoom(roomId, `Game reset by a player.`);
    });

    socket.on('disconnect', () => {
        // Find room and remove player
        for (const roomId in rooms) {
            const room = rooms[roomId];
            const playerIndex = room.players.findIndex(p => p.socketId === socket.id);

            if (playerIndex !== -1) {
                const playerName = room.players[playerIndex].name;
                room.players.splice(playerIndex, 1);

                logToRoom(roomId, `${playerName} disconnected/left.`);

                // If room empty, delete
                if (room.players.length === 0) {
                    delete rooms[roomId];
                    logToRoom(roomId, `Room deleted (empty).`);
                } else {
                    // Update game state for remaining players
                    // NOTE: This resets the game state, similar to join logic.
                    // Ideally we should handle "pause" or "AI replacement", but for now we sync the list.
                    const playerNames = room.players.map(p => p.name);
                    room.game = new YutGame(playerNames);
                    io.to(roomId).emit('game_state_update', room.game.getState());
                }
                break;
            }
        }
    });
});

const PORT = 3001;
httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
