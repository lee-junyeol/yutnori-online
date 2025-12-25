import React, { useState, useEffect } from 'react';
import { useGameStore } from '../../store/gameStore';
import { YutResult } from '../../logic/types';
import { YutThrowScene } from '../3d/YutThrowScene';

const YUT_NAMES: Record<number, string> = {
    [YutResult.BACK_DO]: 'Back-Do',
    [YutResult.DO]: 'Do',
    [YutResult.GAE]: 'Gae',
    [YutResult.GEOL]: 'Geol',
    [YutResult.YUT]: 'Yut',
    [YutResult.MO]: 'Mo',
};

export const GameControls: React.FC = () => {
    const { gameState, throwYut, resetGame, lastThrow, playerName } = useGameStore();
    const { currentTurnPlayerIndex, players, yutResults, isGameOver, winnerIndex } = gameState;
    const currentPlayer = players[currentTurnPlayerIndex];
    const isMyTurn = currentPlayer.name === playerName;

    const [isThrowing, setIsThrowing] = useState(false);
    const [throwResult, setThrowResult] = useState<YutResult | null>(null);

    // Watch for new throws from server (or local)
    useEffect(() => {
        if (lastThrow) {
            console.log('GameControls received lastThrow:', lastThrow);
            setThrowResult(lastThrow.result);
            setIsThrowing(true);

            // If screen is too short, the 3D scene is hidden (CSS 'tall:flex').
            // We must auto-complete the animation so the game doesn't get stuck.
            if (window.innerHeight < 780) {
                setTimeout(() => {
                    handleAnimationComplete();
                }, 2000); // Wait 2s to show "Throwing..." briefly
            }
        }
    }, [lastThrow]);

    const handleThrow = () => {
        if (!isMyTurn) return;
        throwYut();
    };

    const handleAnimationComplete = () => {
        setIsThrowing(false);
        setThrowResult(null);
    };

    return (
        <div className="flex flex-col gap-2 p-2 bg-white dark:bg-gray-800 rounded-lg shadow-md w-full h-full transition-colors duration-300 overflow-hidden">
            {/* Turn Info */}
            <div className="text-center shrink-0">
                <p className="text-xs text-gray-500 dark:text-gray-400">Current Turn</p>
                <p className="text-lg font-bold text-blue-600 dark:text-blue-400 truncate">
                    {currentPlayer.name} {isMyTurn ? '(You)' : ''}
                </p>
            </div>

            {/* Throw/Action Button */}
            <div className="flex justify-center shrink-0">
                <button
                    onClick={isGameOver ? resetGame : handleThrow}
                    disabled={!isGameOver && (isThrowing || !isMyTurn || gameState.throwsRemaining <= 0)}
                    className={`w-full py-3 text-white font-bold rounded-lg shadow transition disabled:opacity-50 disabled:cursor-not-allowed text-sm ${isGameOver
                            ? 'bg-green-600 hover:bg-green-700'
                            : 'bg-amber-600 hover:bg-amber-700 active:scale-95'
                        }`}
                >
                    {isGameOver
                        ? `Game Over! ${winnerIndex !== null ? players[winnerIndex].name : ''} Wins! (Play Again)`
                        : isThrowing
                            ? 'Throwing...'
                            : (isMyTurn
                                ? (gameState.throwsRemaining > 0 ? 'Throw Yut' : 'Move Pieces')
                                : 'Waiting...')}
                </button>
            </div>

            {/* Available Moves */}
            <div className="bg-gray-100 dark:bg-gray-700 p-2 rounded transition-colors flex-1 min-h-[80px] overflow-y-auto">
                <p className="text-xs font-semibold mb-1 text-gray-700 dark:text-gray-300">Moves:</p>
                <div className="flex flex-wrap gap-1">
                    {yutResults.length === 0 ? (
                        <span className="text-xs text-gray-400 italic">None</span>
                    ) : (
                        yutResults.map((res, idx) => (
                            <span key={idx} className="px-2 py-0.5 bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded shadow-sm text-xs font-medium text-gray-800 dark:text-white">
                                {YUT_NAMES[res]}
                            </span>
                        ))
                    )}
                </div>
            </div>

            {/* Hidden 3D Scene for Logic (Optional: Keep it mounted but hidden if needed for logic, or remove if logic is separate) */}
            {/* We need YutThrowScene for the animation logic? If so, keep it hidden. */}
            {/* 3D Scene - Visible only on tall screens (min-height: 780px) */}
            <div className="hidden tall:flex w-full flex-1 min-h-0 bg-gray-200 dark:bg-gray-700 items-center justify-center relative overflow-hidden rounded-lg shrink-0">
                <YutThrowScene result={isThrowing ? throwResult : null} onAnimationComplete={handleAnimationComplete} />
                {!isThrowing && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
                        <span className="text-xl md:text-2xl font-bold text-gray-500 dark:text-gray-400">YUTNORI</span>
                    </div>
                )}
            </div>
        </div>
    );
};
