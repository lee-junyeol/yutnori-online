export type PlayerID = 'player1' | 'player2' | 'player3' | 'player4';

export type YutResult = 'do' | 'gae' | 'geol' | 'yut' | 'mo' | 'backdo' | 'nak';

export interface Piece {
    id: string;
    owner: PlayerID;
    position: number; // 0: Start, 1-29: Board, 99: Finish
    groupID?: string; // If stacked, they share a groupID
    isFinished: boolean;
}

export interface GameState {
    players: PlayerID[];
    currentPlayerIndex: number;
    pieces: Piece[];
    yutResults: YutResult[]; // Queue of results (e.g. Yut -> throw again -> Gae -> [Yut, Gae])
    winner: PlayerID | null;

    throwYut: () => void;
    movePiece: (pieceId: string, resultIndex: number) => void;
    skipTurn: () => void; // For Nak or no moves
    resetGame: () => void;
}
