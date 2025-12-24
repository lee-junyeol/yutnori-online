import React from 'react';
import { useGameStore } from '../../store/gameStore';
import { BOARD_NODES } from '../../logic/board';
import { YutResult } from '../../logic/types';
import type { Piece } from '../../logic/types';
import clsx from 'clsx';

const YUT_NAMES: Record<number, string> = {
    [YutResult.BACK_DO]: 'Back-Do',
    [YutResult.DO]: 'Do',
    [YutResult.GAE]: 'Gae',
    [YutResult.GEOL]: 'Geol',
    [YutResult.YUT]: 'Yut',
    [YutResult.MO]: 'Mo',
};

// Node positions (0-100%)
// Standard Yutnori Board: Square with diagonals.
// 0 (Start) is off-board usually, but let's put it at bottom right outside.
// 1-5: Right side (Bottom-Right to Top-Right)
// 6-10: Top side (Top-Right to Top-Left)
// 11-15: Left side (Top-Left to Bottom-Left)
// 16-20: Bottom side (Bottom-Left to Bottom-Right)
// Center: 23
// Diagonals: 
// 5 -> 21 -> 22 -> 23 -> 24 -> 25 -> 15
// 10 -> 26 -> 27 -> 23 -> 28 -> 29 -> 20

const NODE_POSITIONS: Record<number, { x: number; y: number }> = {
    0: { x: 50, y: 85 }, // Start Zone (Bottom Center, Inside)

    // Right Side (Upwards)
    1: { x: 95, y: 77 },
    2: { x: 95, y: 59 },
    3: { x: 95, y: 41 },
    4: { x: 95, y: 23 },
    5: { x: 95, y: 5 }, // Top Right Corner

    // Top Side (Leftwards)
    6: { x: 77, y: 5 },
    7: { x: 59, y: 5 },
    8: { x: 41, y: 5 },
    9: { x: 23, y: 5 },
    10: { x: 5, y: 5 }, // Top Left Corner

    // Left Side (Downwards)
    11: { x: 5, y: 23 },
    12: { x: 5, y: 41 },
    13: { x: 5, y: 59 },
    14: { x: 5, y: 77 },
    15: { x: 5, y: 95 }, // Bottom Left Corner

    // Bottom Side (Rightwards)
    16: { x: 23, y: 95 },
    17: { x: 41, y: 95 },
    18: { x: 59, y: 95 },
    19: { x: 77, y: 95 },
    20: { x: 95, y: 95 }, // Goal Node (Bottom Right)

    // Center
    23: { x: 50, y: 50 },

    // Diagonal 1 (5 -> 15)
    21: { x: 80, y: 20 }, // 5 -> 23
    22: { x: 65, y: 35 },
    24: { x: 35, y: 65 }, // 23 -> 15
    25: { x: 20, y: 80 },

    // Diagonal 2 (10 -> 20)
    26: { x: 20, y: 20 }, // 10 -> 23
    27: { x: 35, y: 35 },
    28: { x: 65, y: 65 }, // 23 -> 20
    29: { x: 80, y: 80 },
};

const NODE_NAMES: Record<number, string> = {
    1: '도', 2: '개', 3: '걸', 4: '윷', 5: '모',
    6: '뒷도', 7: '뒷개', 8: '뒷걸', 9: '뒷윷', 10: '뒷모',
    11: '찌도', 12: '찌개', 13: '찌걸', 14: '찌윷', 15: '찌모',
    16: '날도', 17: '날개', 18: '날걸', 19: '날윷', 20: '참먹이',
    21: '모도', 22: '모개', 23: '방', 24: '속윷', 25: '속모',
    26: '뒷모도', 27: '뒷모개', 28: '방수기', 29: '안찌'
};

interface GameBoardProps {
    showNodeNumbers: boolean;
}

export const GameBoard: React.FC<GameBoardProps> = ({ showNodeNumbers }) => {
    const { gameState, movePiece, playerName } = useGameStore();
    const { players, currentTurnPlayerIndex, yutResults } = gameState;
    const currentPlayer = players[currentTurnPlayerIndex];
    const isMyTurn = currentPlayer.name === playerName;

    // Helper to get pieces at a node
    const getPiecesAtNode = (nodeId: number) => {
        const pieces: { piece: Piece; playerIndex: number }[] = [];
        players.forEach((player, pIdx) => {
            player.pieces.forEach((piece) => {
                if (piece.currentNodeId === nodeId && !piece.isFinished) {
                    pieces.push({ piece, playerIndex: pIdx });
                }
            });
        });
        return pieces;
    };

    const handleNodeClick = (nodeId: number) => {
        // Logic to handle click
        // If we have a selected piece, try to move it here?
        // Or if we click a piece, select it?
        // For now, let's just implement click on Piece to move using first available Yut result.
        // This is temporary for testing.
    };


    const [selectedPiece, setSelectedPiece] = React.useState<{ playerIndex: number, pieceIndex: number } | null>(null);

    const handlePieceClick = (playerIndex: number, pieceIndex: number) => {
        if (!isMyTurn) return;
        if (playerIndex !== currentTurnPlayerIndex) return;
        if (yutResults.length === 0) return;

        // If only one result, move immediately
        if (yutResults.length === 1) {
            movePiece(playerIndex, pieceIndex, 0);
            setSelectedPiece(null);
            return;
        }

        // If multiple results, toggle selection
        if (selectedPiece?.playerIndex === playerIndex && selectedPiece?.pieceIndex === pieceIndex) {
            setSelectedPiece(null); // Deselect
        } else {
            setSelectedPiece({ playerIndex, pieceIndex });
        }
    };

    const handleMoveSelect = (yutResultIndex: number) => {
        if (!selectedPiece) return;
        movePiece(selectedPiece.playerIndex, selectedPiece.pieceIndex, yutResultIndex);
        setSelectedPiece(null);
    };



    return (
        <div className="relative w-full max-w-[500px] aspect-square bg-amber-100 dark:bg-[#3d2b1f] rounded-lg mx-auto transition-colors duration-300 shadow-xl">
            {/* Board Lines (Border + Diagonals) */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }}>
                {/* Outer Border */}
                <rect x="5%" y="5%" width="90%" height="90%" rx="8" fill="none" stroke="currentColor" strokeWidth="8" className="text-amber-800 dark:text-[#2a1d15]" />
                {/* Diagonal Lines */}
                <line x1="5%" y1="5%" x2="95%" y2="95%" stroke="currentColor" strokeWidth="4" className="text-amber-800 dark:text-[#2a1d15]" />
                <line x1="95%" y1="5%" x2="5%" y2="95%" stroke="currentColor" strokeWidth="4" className="text-amber-800 dark:text-[#2a1d15]" />
            </svg>


            {/* Render Nodes */}
            {Object.values(BOARD_NODES).map((node) => {
                const pos = NODE_POSITIONS[node.id];
                if (!pos) return null;

                const pieces = getPiecesAtNode(node.id);

                // Special rendering for Start Node (0)
                if (node.id === 0) {
                    // Group pieces by player
                    const piecesByPlayer = Array.from({ length: 4 }, (_, i) =>
                        pieces.filter(p => p.playerIndex === i)
                    );

                    return (
                        <div
                            key={node.id}
                            className="absolute flex gap-6 justify-center"
                            style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: 'translate(-50%, -50%)' }}
                        >
                            {piecesByPlayer.map((playerPieces, pIdx) => {
                                if (playerPieces.length === 0) return null;

                                return (
                                    <div key={pIdx} className="relative w-8 h-8">
                                        {playerPieces.map(({ piece, playerIndex }, idx) => {
                                            const isSelected = selectedPiece?.playerIndex === playerIndex && selectedPiece?.pieceIndex === piece.id;
                                            return (
                                                <div key={`${playerIndex}-${piece.id}`} className="absolute top-0 left-0" style={{ zIndex: idx }}>
                                                    <div
                                                        className={clsx(
                                                            "w-8 h-8 rounded-full border-2 shadow-md cursor-pointer transition-transform hover:scale-110 flex items-center justify-center text-xs font-bold text-white",
                                                            playerIndex === 0 ? "bg-blue-500 border-blue-700" :
                                                                playerIndex === 1 ? "bg-red-500 border-red-700" :
                                                                    playerIndex === 2 ? "bg-green-500 border-green-700" :
                                                                        "bg-yellow-500 border-yellow-700",
                                                            isSelected && "ring-4 ring-white ring-opacity-70 scale-125 z-50"
                                                        )}
                                                        style={{
                                                            transform: `translate(${idx * 4}px, ${idx * -4}px)`
                                                        }}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handlePieceClick(playerIndex, piece.id);
                                                        }}
                                                    >
                                                        {/* Show piece ID or something to distinguish */}
                                                        {/* {piece.id + 1} */}
                                                    </div>
                                                    {/* Selection Menu */}
                                                    {isSelected && (
                                                        <div className="absolute top-full left-1/2 transform -translate-x-1/2 mt-2 bg-white rounded-lg shadow-xl p-2 z-[100] flex flex-col gap-1 min-w-[80px]">
                                                            {yutResults.map((result, rIdx) => (
                                                                <button
                                                                    key={rIdx}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleMoveSelect(rIdx);
                                                                    }}
                                                                    className="px-3 py-1 text-sm font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded transition-colors whitespace-nowrap"
                                                                >
                                                                    {YUT_NAMES[result]}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })}
                            {pieces.length === 0 && (
                                <div className="text-xs text-gray-400 dark:text-gray-500 whitespace-nowrap">Start</div>
                            )}
                        </div>
                    );
                }

                return (
                    <div
                        key={node.id}
                        className={clsx(
                            "absolute w-8 h-8 rounded-full border-2 flex items-center justify-center transform -translate-x-1/2 -translate-y-1/2 transition-colors",
                            node.type === 'start' || node.type === 'end' ? "bg-red-200 border-red-500 dark:bg-red-900/80 dark:border-red-800" :
                                node.type === 'corner' || node.type === 'center' ? "bg-amber-300 border-amber-600 dark:bg-amber-700 dark:border-amber-600" :
                                    "bg-white border-gray-400 dark:bg-[#5d4037] dark:border-[#3e2723]"
                        )}
                        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                        onClick={() => handleNodeClick(node.id)}
                    >
                        {showNodeNumbers && NODE_NAMES[node.id] && (
                            <span className="absolute -top-5 left-1/2 transform -translate-x-1/2 text-[10px] whitespace-nowrap font-bold text-gray-600 dark:text-gray-300 bg-white/80 dark:bg-black/60 px-1 rounded pointer-events-none">
                                {NODE_NAMES[node.id]}
                            </span>
                        )}

                        {/* Render Pieces (Stacked for normal nodes) */}
                        {pieces.map(({ piece, playerIndex }, idx) => {
                            const isSelected = selectedPiece?.playerIndex === playerIndex && selectedPiece?.pieceIndex === piece.id;
                            return (
                                <React.Fragment key={`${playerIndex}-${piece.id}`}>
                                    <div
                                        className={clsx(
                                            "absolute w-6 h-6 rounded-full border-2 shadow-md cursor-pointer transition-transform hover:scale-110",
                                            playerIndex === 0 ? "bg-blue-500 border-blue-700" :
                                                playerIndex === 1 ? "bg-red-500 border-red-700" :
                                                    playerIndex === 2 ? "bg-green-500 border-green-700" :
                                                        "bg-yellow-500 border-yellow-700",
                                            isSelected && "ring-4 ring-white ring-opacity-70 scale-125 z-50"
                                        )}
                                        style={{
                                            transform: `translate(${idx * 4}px, ${idx * -4}px)`,
                                            zIndex: 10 + idx
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handlePieceClick(playerIndex, piece.id);
                                        }}
                                    />
                                    {/* Selection Menu */}
                                    {isSelected && (
                                        <div className="absolute top-8 left-1/2 transform -translate-x-1/2 bg-white rounded-lg shadow-xl p-2 z-[100] flex flex-col gap-1 min-w-[80px]">
                                            {yutResults.map((result, rIdx) => (
                                                <button
                                                    key={rIdx}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleMoveSelect(rIdx);
                                                    }}
                                                    className="px-3 py-1 text-sm font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded transition-colors whitespace-nowrap"
                                                >
                                                    {YUT_NAMES[result]}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
};
