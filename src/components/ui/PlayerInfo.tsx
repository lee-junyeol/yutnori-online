import React from 'react';
import clsx from 'clsx';
import { useGameStore } from '../../store/gameStore';
import { Badge } from '../shadcn/ui/badge';
import { Card } from '../shadcn/ui/card';
import { useI18n } from '../../i18n';

export const PlayerInfo: React.FC = () => {
  const { m } = useI18n();
  const { gameState } = useGameStore();
  const { players, currentTurnPlayerIndex } = gameState;
  const dense = players.length >= 4;

  return (
    <div
      className={clsx(
        'grid h-full w-full grid-cols-1 auto-rows-fr gap-1',
        'lg:flex lg:flex-row lg:gap-[10px]',
      )}
    >
      {players.map((player, idx) => {
        const isCurrent = idx === currentTurnPlayerIndex;
        const displayName = player.name.length > 8 ? `${player.name.slice(0, 8)}…` : player.name;

        return (
          <Card
            key={player.id}
            className={clsx(
              'squircle-inner flex h-full min-h-0 flex-col justify-center rounded-[10px] border p-1 transition-all lg:flex-1 lg:justify-start lg:p-2',
              isCurrent
                ? 'border-blue-400 bg-blue-50/90 shadow-md dark:border-blue-500 dark:bg-blue-900/30'
                : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800',
            )}
          >
            <div className="mb-0.5 flex items-center justify-between lg:mb-1">
              <h3 className={clsx('font-bold text-slate-900 dark:text-white', dense ? 'text-[10px] leading-tight' : 'text-[11px]', 'lg:text-sm')}>
                {displayName}
              </h3>
              <Badge variant="outline" className={clsx('px-1 py-0 text-[10px]', dense ? 'leading-3' : '', 'lg:text-xs')}>
                {m.player.score}: {player.score}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-0.5 lg:gap-1">
              {player.pieces.map((piece) => {
                return (
                  <div
                    key={piece.id}
                    className={clsx(
                      dense ? 'h-3 w-3 rounded-full border transition-transform' : 'h-3.5 w-3.5 rounded-full border transition-transform',
                      piece.isFinished
                        ? 'border-slate-400 bg-slate-300 dark:border-slate-500 dark:bg-slate-600'
                        : idx === 0
                          ? 'border-blue-700 bg-blue-500'
                          : idx === 1
                            ? 'border-red-700 bg-red-500'
                          : idx === 2
                            ? 'border-green-700 bg-green-500'
                            : 'border-yellow-700 bg-yellow-500',
                    )}
                    title={`${m.player.piece} ${piece.id} - ${piece.isFinished ? m.player.finished : m.player.node(piece.currentNodeId)}`}
                  />
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
};
