export const YutResult = {
    NAK: 0,
    BACK_DO: -1,
    DO: 1,
    GAE: 2,
    GEOL: 3,
    YUT: 4,
    MO: 5,
} as const;

export type YutResult = typeof YutResult[keyof typeof YutResult];

export interface Piece {
    id: number;
    ownerIndex: number; // 0-3
    currentNodeId: number; // 0 = Start, 999 = Finished? Or use a specific ID. Let's use 0 for Start, -1 for Finished? Or a boolean.
    isFinished: boolean;
}

export interface Player {
    id: string;
    name: string;
    pieces: Piece[];
    score: number;
}

export interface GameState {
    players: Player[];
    currentTurnPlayerIndex: number;
    yutResults: YutResult[]; // Pool of available moves
    throwsRemaining: number; // Number of throws allowed
    isGameOver: boolean;
    winnerIndex: number | null;
}

export type NodeType = 'normal' | 'corner' | 'center' | 'start' | 'end';

export interface BoardNode {
    id: number;
    type: NodeType;
    next: number; // Default path
    shortcut?: number; // Shortcut path (only for corners/center)
    prev?: number; // For Back-Do logic (might need multiple for center)
}
