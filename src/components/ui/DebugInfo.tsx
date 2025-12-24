import React from 'react';
import { useGameStore } from '../../store/gameStore';

export const DebugInfo: React.FC = () => {
    const state = useGameStore();

    return (
        <div className="fixed top-0 right-0 bg-black/80 text-white p-4 text-xs font-mono max-w-xs h-screen overflow-auto z-50">
            <h3 className="font-bold border-b border-gray-600 mb-2">Debug Info</h3>

            <div className="mb-4">
                <div className="text-gray-400">Current Player</div>
                <div className="text-green-400">{state.players[state.currentPlayerIndex]}</div>
            </div>

            <div className="mb-4">
                <div className="text-gray-400">Yut Results</div>
                <div>{JSON.stringify(state.yutResults)}</div>
            </div>

            <div className="mb-4">
                <div className="text-gray-400">Winner</div>
                <div>{state.winner || 'None'}</div>
            </div>

            <div className="mb-4">
                <div className="text-gray-400">Pieces (On Board)</div>
                {state.pieces.filter(p => p.position !== 0 && !p.isFinished).map(p => (
                    <div key={p.id}>{p.id}: Pos {p.position}</div>
                ))}
            </div>

            <div className="mb-4">
                <div className="text-gray-400">Pieces (Start)</div>
                {state.pieces.filter(p => p.position === 0).map(p => (
                    <div key={p.id}>{p.id}</div>
                ))}
            </div>
        </div>
    );
};
