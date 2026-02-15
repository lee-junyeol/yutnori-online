import React from 'react';
import { useGameStore } from '../../store/gameStore';
import { BOARD_NODES } from '../../logic/board';
import type { Piece } from '../../logic/types';
import clsx from 'clsx';
import { useI18n } from '../../i18n';
import { MoveOptionsPopover } from './MoveOptionsPopover';

const NODE_POSITIONS: Record<number, { x: number; y: number }> = {
  0: { x: 50, y: 85 },
  1: { x: 95, y: 77 },
  2: { x: 95, y: 59 },
  3: { x: 95, y: 41 },
  4: { x: 95, y: 23 },
  5: { x: 95, y: 5 },
  6: { x: 77, y: 5 },
  7: { x: 59, y: 5 },
  8: { x: 41, y: 5 },
  9: { x: 23, y: 5 },
  10: { x: 5, y: 5 },
  11: { x: 5, y: 23 },
  12: { x: 5, y: 41 },
  13: { x: 5, y: 59 },
  14: { x: 5, y: 77 },
  15: { x: 5, y: 95 },
  16: { x: 23, y: 95 },
  17: { x: 41, y: 95 },
  18: { x: 59, y: 95 },
  19: { x: 77, y: 95 },
  20: { x: 95, y: 95 },
  23: { x: 50, y: 50 },
  21: { x: 80, y: 20 },
  22: { x: 65, y: 35 },
  24: { x: 35, y: 65 },
  25: { x: 20, y: 80 },
  26: { x: 20, y: 20 },
  27: { x: 35, y: 35 },
  28: { x: 65, y: 65 },
  29: { x: 80, y: 80 },
};

interface GameBoardProps {
  showNodeNumbers: boolean;
}

const EMPHASIZED_NODE_IDS = new Set([5, 10, 15, 20, 23]);

export const GameBoard: React.FC<GameBoardProps> = ({ showNodeNumbers }) => {
  const { m } = useI18n();
  const { gameState, movePiece, playerName } = useGameStore();
  const { players, currentTurnPlayerIndex, yutResults } = gameState;
  const currentPlayer = players[currentTurnPlayerIndex];
  const isMyTurn = currentPlayer?.name === playerName;
  const [selectedPieceId, setSelectedPieceId] = React.useState<number | null>(null);
  const [selectedAnchorEl, setSelectedAnchorEl] = React.useState<HTMLElement | null>(null);
  const selectedPiece = currentPlayer?.pieces.find((piece) => piece.id === selectedPieceId && !piece.isFinished) ?? null;

  React.useEffect(() => {
    setSelectedPieceId(null);
    setSelectedAnchorEl(null);
  }, [currentTurnPlayerIndex, yutResults.length]);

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

  const handleSelectPiece = (piece: Piece, ownerIndex: number, anchorEl: HTMLElement) => {
    if (!isMyTurn || ownerIndex !== currentTurnPlayerIndex || piece.isFinished || yutResults.length === 0) {
      return;
    }

    if (yutResults.length === 1) {
      movePiece(currentTurnPlayerIndex, piece.id, 0);
      setSelectedPieceId(null);
      setSelectedAnchorEl(null);
      return;
    }

    const willUnselect = selectedPieceId === piece.id;
    setSelectedPieceId(willUnselect ? null : piece.id);
    setSelectedAnchorEl(willUnselect ? null : anchorEl);
  };

  const handleMoveSelect = (resultIndex: number) => {
    if (selectedPieceId === null) return;
    movePiece(currentTurnPlayerIndex, selectedPieceId, resultIndex);
    setSelectedPieceId(null);
    setSelectedAnchorEl(null);
  };

  return (
    <div className="relative mx-auto h-full w-full box-border rounded-lg bg-amber-100 p-[2.5%] shadow-xl transition-colors duration-300 dark:bg-[#3d2b1f]">
      {players.length === 0 && (
        <div className="absolute inset-0 z-10 flex items-center justify-center text-sm font-semibold text-amber-900/80 dark:text-amber-100/80">
          {m.board.waitingPlayers}
        </div>
      )}

      <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 0 }}>
        <rect x="5%" y="5%" width="90%" height="90%" rx="8" fill="none" stroke="currentColor" strokeWidth="8" className="text-amber-800 dark:text-[#2a1d15]" />
        <line x1="5%" y1="5%" x2="95%" y2="95%" stroke="currentColor" strokeWidth="4" className="text-amber-800 dark:text-[#2a1d15]" />
        <line x1="95%" y1="5%" x2="5%" y2="95%" stroke="currentColor" strokeWidth="4" className="text-amber-800 dark:text-[#2a1d15]" />
      </svg>

      {Object.values(BOARD_NODES).map((node) => {
        const pos = NODE_POSITIONS[node.id];
        if (!pos) return null;
        if (node.id === 0) return null;
        const isEmphasizedNode = EMPHASIZED_NODE_IDS.has(node.id);

        // Waiting pieces are rendered in a dedicated dock outside the board.
        const pieces = node.id === 0 ? [] : getPiecesAtNode(node.id);

        return (
          <div
            key={node.id}
            className={clsx(
              'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 transition-colors',
              isEmphasizedNode
                ? 'h-9 w-9 border-amber-500 bg-amber-200 dark:border-[#5b3a2a] dark:bg-[#7a4f3a]'
                : 'h-8 w-8 border-gray-400 bg-white dark:border-[#3e2723] dark:bg-[#5d4037]',
            )}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
          >
            {showNodeNumbers && m.board.nodeNames[node.id] && (
              <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-white/80 px-1 text-[10px] font-bold text-gray-600 dark:bg-black/60 dark:text-gray-300">
                {m.board.nodeNames[node.id]}
              </span>
            )}

              {pieces.map(({ piece, playerIndex }, idx) => (
                <button
                  type="button"
                  key={`${playerIndex}-${piece.id}`}
                  onClick={(event) => handleSelectPiece(piece, playerIndex, event.currentTarget)}
                  className={clsx(
                    'absolute h-6 w-6 rounded-full border-2 shadow-md',
                    playerIndex === 0 ? 'border-blue-700 bg-blue-500' :
                    playerIndex === 1 ? 'border-red-700 bg-red-500' :
                      playerIndex === 2 ? 'border-green-700 bg-green-500' :
                        'border-yellow-700 bg-yellow-500',
                  isMyTurn && playerIndex === currentTurnPlayerIndex && !piece.isFinished && yutResults.length > 0 && 'cursor-pointer',
                  isMyTurn && playerIndex === currentTurnPlayerIndex && selectedPieceId === piece.id && 'ring-2 ring-amber-400 ring-offset-1',
                )}
                disabled={!isMyTurn || playerIndex !== currentTurnPlayerIndex || piece.isFinished || yutResults.length === 0}
                style={{ transform: `translate(${idx * 4}px, ${idx * -4}px)`, zIndex: 10 + idx }}
                />
              ))}
            </div>
          );
        })}

      <MoveOptionsPopover
        open={Boolean(isMyTurn && selectedPiece && yutResults.length > 1)}
        anchorEl={selectedAnchorEl}
        optionLabels={yutResults.map((result) => m.board.yutNames[result])}
        onSelect={handleMoveSelect}
      />
    </div>
  );
};
