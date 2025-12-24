import React from 'react';
import { useGameStore } from '../../store/gameStore';
import clsx from 'clsx';

export const PlayerInfo: React.FC = () => {
    const { gameState } = useGameStore();
    const { players, currentTurnPlayerIndex } = gameState;

    return (
        <div className="flex flex-col lg:flex-row gap-2 w-full h-full">
            {players.map((player, idx) => (
                <div
                    key={player.id}
                    className={clsx(
                        "flex-1 p-2 rounded-lg border transition-all flex flex-col justify-center min-h-0",
                        idx === currentTurnPlayerIndex
                            ? "border-blue-500 bg-blue-50 dark:bg-blue-900/30 shadow-md"
                            : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                    )}
                >
                    <div className="flex justify-between items-center mb-1">
                        <h3 className="font-bold text-sm text-gray-900 dark:text-white truncate max-w-[80px]">{player.name}</h3>
                        <span className="text-xs text-gray-500 dark:text-gray-400">Score: {player.score}</span>
                    </div>

                    <div className="flex gap-1 flex-wrap">
                        {player.pieces.map((piece) => (
                            <div
                                key={piece.id}
                                className={clsx(
                                    "w-3 h-3 rounded-full border",
                                    piece.isFinished ? "bg-gray-300 border-gray-400 dark:bg-gray-600 dark:border-gray-500" :
                                        idx === 0 ? "bg-blue-500 border-blue-700" :
                                            idx === 1 ? "bg-red-500 border-red-700" :
                                                idx === 2 ? "bg-green-500 border-green-700" :
                                                    "bg-yellow-500 border-yellow-700"
                                )}
                                title={`Piece ${piece.id} - ${piece.isFinished ? 'Finished' : `Node ${piece.currentNodeId}`}`}
                            />
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );

};
