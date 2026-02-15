import React from 'react';
import clsx from 'clsx';
import { useGameStore } from '../../store/gameStore';
import { useI18n } from '../../i18n';
import { MoveOptionsPopover } from './MoveOptionsPopover';

const getPieceColorClass = (playerIndex: number) => (
  playerIndex === 0
    ? 'border-blue-700 bg-blue-500'
    : playerIndex === 1
      ? 'border-red-700 bg-red-500'
      : playerIndex === 2
        ? 'border-green-700 bg-green-500'
        : 'border-yellow-700 bg-yellow-500'
);

export const WaitingPiecesDock: React.FC = () => {
  const { m } = useI18n();
  const { gameState, movePiece, playerName } = useGameStore();
  const { players, currentTurnPlayerIndex, yutResults } = gameState;
  const currentPlayer = players[currentTurnPlayerIndex];
  const isMyTurn = currentPlayer?.name === playerName;
  const [selectedPieceId, setSelectedPieceId] = React.useState<number | null>(null);
  const [selectedAnchorEl, setSelectedAnchorEl] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    setSelectedPieceId(null);
    setSelectedAnchorEl(null);
  }, [currentTurnPlayerIndex, yutResults.length]);

  const waitingByPlayer = players.map((player, playerIndex) => ({
    playerIndex,
    pieces: player.pieces.filter((piece) => piece.currentNodeId === 0 && !piece.isFinished),
  }));

  const handleSelectWaitingPiece = (playerIndex: number, pieceId: number, anchorEl: HTMLElement) => {
    if (!isMyTurn || playerIndex !== currentTurnPlayerIndex || yutResults.length === 0) {
      return;
    }

    if (yutResults.length === 1) {
      movePiece(currentTurnPlayerIndex, pieceId, 0);
      setSelectedPieceId(null);
      setSelectedAnchorEl(null);
      return;
    }

    const willUnselect = selectedPieceId === pieceId;
    setSelectedPieceId(willUnselect ? null : pieceId);
    setSelectedAnchorEl(willUnselect ? null : anchorEl);
  };

  const handleMoveSelect = (resultIndex: number) => {
    if (selectedPieceId === null) return;
    movePiece(currentTurnPlayerIndex, selectedPieceId, resultIndex);
    setSelectedPieceId(null);
    setSelectedAnchorEl(null);
  };

  return (
    <div className="flex w-full flex-col gap-1.5 px-1">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
        {waitingByPlayer.map(({ playerIndex, pieces }) => {
          const isCurrentPlayerDock = playerIndex === currentTurnPlayerIndex;
          const canInteract = isMyTurn && isCurrentPlayerDock && yutResults.length > 0;

          return (
            <div key={`waiting-player-${playerIndex}`} className="flex items-center">
              <div className="relative h-8 w-8">
                {pieces.length === 0 ? (
                  <div className="absolute left-0 top-0 h-6 w-6 rounded-full border-2 border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800" />
                ) : (
                  pieces.map((piece, idx) => (
                    <div
                      key={`waiting-${playerIndex}-${piece.id}`}
                      className="absolute left-0 top-0"
                      style={{ transform: `translate(${idx * 3}px, ${idx * -3}px)`, zIndex: 10 + idx }}
                    >
                      <button
                        type="button"
                        onClick={(event) => handleSelectWaitingPiece(playerIndex, piece.id, event.currentTarget)}
                        className={clsx(
                          'h-6 w-6 rounded-full border-2 shadow-sm transition-transform active:scale-95',
                          getPieceColorClass(playerIndex),
                          canInteract ? 'cursor-pointer' : 'cursor-default',
                          canInteract && selectedPieceId === piece.id && 'ring-2 ring-amber-400 ring-offset-1',
                          !canInteract && 'opacity-85',
                        )}
                        disabled={!canInteract}
                        title={`${m.player.piece} ${piece.id}`}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <MoveOptionsPopover
        open={Boolean(isMyTurn && selectedPieceId !== null && yutResults.length > 1)}
        anchorEl={selectedAnchorEl}
        optionLabels={yutResults.map((result) => m.board.yutNames[result])}
        onSelect={handleMoveSelect}
      />
    </div>
  );
};
