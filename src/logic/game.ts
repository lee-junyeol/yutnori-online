import type { GameState, Piece } from './types';
import { YutResult } from './types';
import { BOARD_NODES, getNextNode } from './board';
import { rollYut } from './yut';

export class YutGame {
    private state: GameState;

    constructor(playerNames: string[]) {
        this.state = this.getInitialState(playerNames);
    }

    private getInitialState(playerNames: string[]): GameState {
        return {
            players: playerNames.map((name, index) => ({
                id: `p${index}`,
                name,
                score: 0,
                pieces: Array(4).fill(null).map((_, pIndex) => ({
                    id: pIndex,
                    ownerIndex: index,
                    currentNodeId: 0, // 0 is Start
                    isFinished: false,
                })),
            })),
            currentTurnPlayerIndex: 0,
            yutResults: [],
            throwsRemaining: 1, // Start with 1 throw
            isGameOver: false,
            winnerIndex: null,
        };
    }

    public getState(): GameState {
        return this.state;
    }

    public throwYut(): YutResult {
        if (this.state.isGameOver) throw new Error('Game is over');
        if (this.state.throwsRemaining <= 0) throw new Error('No throws remaining');

        const result = rollYut();
        this.applyThrowResult(result);
        return result;
    }

    public applyThrowResult(result: YutResult): void {
        if (this.state.isGameOver) throw new Error('Game is over');
        if (this.state.throwsRemaining <= 0) throw new Error('No throws remaining');

        this.state.throwsRemaining--;

        if (result !== YutResult.NAK) {
            this.state.yutResults.push(result);
        }

        if (result === YutResult.YUT || result === YutResult.MO) {
            this.state.throwsRemaining++;
        }

        if (this.state.yutResults.length === 0 && this.state.throwsRemaining === 0) {
            this.endTurn();
        }
    }

    public getValidMoves(playerIndex: number, pieceIndex: number): number[] {
        if (this.state.isGameOver) return [];
        if (playerIndex !== this.state.currentTurnPlayerIndex) return [];

        const player = this.state.players[playerIndex];
        if (!player) return [];

        const piece = player.pieces[pieceIndex];
        if (!piece || piece.isFinished) return [];

        const validMoveIndexes: number[] = [];

        for (let i = 0; i < this.state.yutResults.length; i++) {
            const yutResult = this.state.yutResults[i];
            if (yutResult === YutResult.NAK) continue;

            const { destinationId } = this.calculateMove(piece.currentNodeId, yutResult);
            if (BOARD_NODES[destinationId] !== undefined) {
                validMoveIndexes.push(i);
            }
        }

        return validMoveIndexes;
    }

    public movePiece(playerIndex: number, pieceIndex: number, yutResultIndex: number): boolean {
        if (this.state.isGameOver) return false;
        if (playerIndex !== this.state.currentTurnPlayerIndex) return false;

        const player = this.state.players[playerIndex];
        const piece = player.pieces[pieceIndex];

        if (piece.isFinished) return false;

        const yutResult = this.state.yutResults[yutResultIndex];
        if (yutResult === undefined) return false;

        // Calculate path
        const { destinationId, isFinished, path } = this.calculateMove(piece.currentNodeId, yutResult);

        // Update Piece
        const oldNodeId = piece.currentNodeId;
        piece.currentNodeId = destinationId;
        piece.isFinished = isFinished;

        // Handle Catching & Carrying
        let caughtOpponent = false;

        if (!isFinished && destinationId !== 0) {
            for (let pIdx = 0; pIdx < this.state.players.length; pIdx++) {
                const otherPlayer = this.state.players[pIdx];
                for (const otherPiece of otherPlayer.pieces) {
                    if (otherPiece.currentNodeId === destinationId && !otherPiece.isFinished) {
                        if (pIdx === playerIndex) {
                            // Same team -> Carry (Eopgi)
                            console.log(`[Game] Grouping piece at ${destinationId}`);
                        } else {
                            // Opponent -> Catch (Jabgi)
                            console.log(`[Game] Catching opponent piece at ${destinationId}`);
                            otherPiece.currentNodeId = 0; // Send back to Start
                            caughtOpponent = true;
                        }
                    }
                }
            }
        }

        // Handle Group Movement (Carrying)
        if (oldNodeId !== 0) {
            player.pieces.forEach(p => {
                if (p !== piece && p.currentNodeId === oldNodeId && !p.isFinished) {
                    p.currentNodeId = destinationId;
                    p.isFinished = isFinished;
                }
            });
        }

        // Remove used Yut Result
        this.state.yutResults.splice(yutResultIndex, 1);

        // Check Win Condition immediately after move
        this.checkWinCondition(playerIndex);
        if (this.state.isGameOver) return true;

        // Turn Management
        if (caughtOpponent) {
            console.log(`[Game] Player ${playerIndex} caught an opponent! Extra turn.`);
            this.state.throwsRemaining++;
        } else if (this.state.yutResults.length === 0 && this.state.throwsRemaining === 0) {
            console.log(`[Game] Turn ended for Player ${playerIndex}.`);
            this.endTurn();
        } else {
            console.log(`[Game] Player ${playerIndex} has moves/throws remaining. Moves: ${this.state.yutResults}, Throws: ${this.state.throwsRemaining}`);
        }

        return true;
    }

    private calculateMove(startNodeId: number, steps: number): { destinationId: number, isFinished: boolean, path: number[] } {
        // Handle Back-Do
        if (steps === -1) {
            if (startNodeId === 0) {
                // Back-Do at Start -> Stay at Start (Kkwang/Miss)
                return { destinationId: 0, isFinished: false, path: [] };
            }
            if (startNodeId === 1) {
                // Back-Do at Node 1 -> Go to Node 20 (User Rule)
                return { destinationId: 20, isFinished: false, path: [20] };
            }
            const prev = this.findPreviousNode(startNodeId);
            return { destinationId: prev, isFinished: false, path: [prev] };
        }

        // Check if we are already at End (20) and moving forward
        if (startNodeId === 20 && steps > 0) {
            return { destinationId: 20, isFinished: true, path: [] };
        }

        let currentId = startNodeId;
        let path: number[] = [];
        let isFinished = false;
        let remainingSteps = steps;

        // Check for Shortcut at Start of Turn
        if (BOARD_NODES[currentId].shortcut) {
            currentId = BOARD_NODES[currentId].shortcut!;
            path.push(currentId);
            remainingSteps--;
        } else {
            // Normal first step
            if (currentId === 0) {
                currentId = 1;
                path.push(currentId);
                remainingSteps--;
            } else {
                currentId = BOARD_NODES[currentId].next;
                path.push(currentId);
                remainingSteps--;
            }
        }

        // Continue remaining steps
        while (remainingSteps > 0) {
            // Check if finished
            if (currentId === 20 && BOARD_NODES[currentId].type === 'end') {
                isFinished = true;
                break;
            }

            const previousId = path.length >= 2 ? path[path.length - 2] : startNodeId;
            currentId = getNextNode(currentId, previousId);
            path.push(currentId);

            if (previousId === 20) {
                isFinished = true;
                break;
            }

            remainingSteps--;
        }

        return { destinationId: currentId, isFinished, path };
    }

    private findPreviousNode(nodeId: number): number {
        for (const id in BOARD_NODES) {
            const node = BOARD_NODES[id];
            if (node.next === nodeId) return Number(id);
            if (node.shortcut === nodeId) return Number(id);
        }
        return 0;
    }

    private endTurn() {
        this.state.currentTurnPlayerIndex = (this.state.currentTurnPlayerIndex + 1) % this.state.players.length;
        this.state.yutResults = [];
        this.state.throwsRemaining = 1;
    }

    private checkWinCondition(playerIndex: number) {
        const player = this.state.players[playerIndex];
        if (player.pieces.every(p => p.isFinished)) {
            this.state.isGameOver = true;
            this.state.winnerIndex = playerIndex;
            player.score += 1; // Increment score
        }
    }
    public resetBoard() {
        const winnerIndex = this.state.winnerIndex;

        // Reset Players (keep scores, reset pieces)
        this.state.players.forEach((player, index) => {
            player.pieces.forEach((piece, pIndex) => {
                piece.currentNodeId = 0;
                piece.isFinished = false;
            });
        });

        // Reset Game State
        this.state.currentTurnPlayerIndex = winnerIndex !== null ? winnerIndex : 0; // Winner starts next game
        this.state.yutResults = [];
        this.state.throwsRemaining = 1;
        this.state.isGameOver = false;
        this.state.winnerIndex = null;
    }
}
