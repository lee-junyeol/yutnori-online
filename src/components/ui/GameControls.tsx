import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { YutResult } from '../../logic/types';
import { createThrowLaunchConfig } from '../../logic/throwLaunch';
import type { ThrowLaunchConfig, ThrowStateFrame } from '../../types/throw';
import { YutThrowScene } from '../3d/YutThrowScene';
import { YutThrowReplayScene } from '../3d/YutThrowReplayScene';
import { Badge } from '../shadcn/ui/badge';
import { Button } from '../shadcn/ui/button';
import { Card, CardContent } from '../shadcn/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
} from '../shadcn/ui/dialog';
import { useI18n } from '../../i18n';

type ActiveThrowContext = {
  throwId: string;
  source: 'local' | 'remote';
  launchConfig: ThrowLaunchConfig | null;
  startedAt: number;
  playerIndex?: number;
};

interface GameControlsProps {
  showDebugVisuals?: boolean;
}

const REMOTE_THROW_WATCHDOG_MS = 20000;
const MOBILE_LOCAL_RESULT_HOLD_MS = 1000;
const MOBILE_REMOTE_RESULT_HOLD_MS = 2200;
const DESKTOP_THROW_MASK_FADE_MS = 550;

const SquareFit: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const update = () => {
      const next = Math.floor(Math.min(host.clientWidth, host.clientHeight));
      setSize(next);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    window.addEventListener('resize', update);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div ref={hostRef} className="h-full w-full grid place-items-center overflow-hidden">
      <div className="shrink-0" style={{ width: `${size}px`, height: `${size}px` }}>
        {children}
      </div>
    </div>
  );
};

export const GameControls: React.FC<GameControlsProps> = ({ showDebugVisuals = false }) => {
  const {
    gameState,
    startThrow,
    submitThrowResult,
    resetGame,
    playerName,
    lastThrow,
    incomingThrow,
    remoteThrowFrame,
  } = useGameStore();
  const { m } = useI18n();

  const { currentTurnPlayerIndex, players, yutResults, isGameOver, winnerIndex } = gameState;
  const currentPlayer = players[currentTurnPlayerIndex];
  const isMyTurn = currentPlayer?.name === playerName;
  const winnerName = winnerIndex !== null ? players[winnerIndex]?.name ?? '' : '';
  const myPlayerIndex = players.findIndex((player) => player.name === playerName);
  const isLastThrowByMe = Boolean(lastThrow && myPlayerIndex !== -1 && lastThrow.playerIndex === myPlayerIndex);

  const [throwToken, setThrowToken] = useState(0);
  const [isThrowing, setIsThrowing] = useState(false);
  const [mobileThrowPopupOpen, setMobileThrowPopupOpen] = useState(false);
  const [isMobileLayout, setIsMobileLayout] = useState(() => window.innerWidth < 1024);
  const [isDarkMode, setIsDarkMode] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  );
  const THROW_DOT_PATTERN = [0, 1, 2, 3, 2, 1] as const;
  const [throwingDotStep, setThrowingDotStep] = useState(0);
  const [latestResult, setLatestResult] = useState<YutResult | null>(null);
  const [activeThrow, setActiveThrow] = useState<ActiveThrowContext | null>(null);
  const [desktopPinnedRemoteFrame, setDesktopPinnedRemoteFrame] = useState<ThrowStateFrame | null>(null);
  const [desktopThrowMaskPhase, setDesktopThrowMaskPhase] = useState<'hidden' | 'showing' | 'fading'>('hidden');
  const [simOpen, setSimOpen] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  const [simCompleted, setSimCompleted] = useState(0);
  const [simTarget, setSimTarget] = useState(200);
  const [simThrowToken, setSimThrowToken] = useState(0);
  const [simLaunchConfig, setSimLaunchConfig] = useState<ThrowLaunchConfig | null>(null);
  const [simStats, setSimStats] = useState<Record<string, number>>({
    '-1': 0,
    '0': 0,
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  });

  const popupCloseTimerRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const simResultCountedTokenRef = useRef(0);
  const simSettledCountedTokenRef = useRef(0);
  const handledIncomingThrowIdRef = useRef<string | null>(null);
  const handledThrowResultIdRef = useRef<string | null>(null);
  const remoteThrowWatchdogRef = useRef<number | null>(null);
  const desktopThrowMaskTimerRef = useRef<number | null>(null);
  const localLatestFrameRef = useRef<ThrowStateFrame | null>(null);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const handler = (event: MediaQueryListEvent) => {
      setIsMobileLayout(event.matches);
    };

    setIsMobileLayout(media.matches);
    media.addEventListener('change', handler);

    return () => {
      media.removeEventListener('change', handler);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setIsDarkMode(root.classList.contains('dark'));
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (popupCloseTimerRef.current) {
        window.clearTimeout(popupCloseTimerRef.current);
      }
      if (simTimerRef.current) {
        window.clearTimeout(simTimerRef.current);
      }
      if (remoteThrowWatchdogRef.current) {
        window.clearTimeout(remoteThrowWatchdogRef.current);
      }
      if (desktopThrowMaskTimerRef.current) {
        window.clearTimeout(desktopThrowMaskTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!(isThrowing && activeThrow?.source === 'remote')) {
      setThrowingDotStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setThrowingDotStep((prev) => (prev + 1) % THROW_DOT_PATTERN.length);
    }, 260);
    return () => window.clearInterval(timer);
  }, [activeThrow?.source, isThrowing]);

  useEffect(() => {
    if (!incomingThrow) {
      return;
    }
    if (handledIncomingThrowIdRef.current === incomingThrow.throwId) {
      return;
    }
    handledIncomingThrowIdRef.current = incomingThrow.throwId;

    if (popupCloseTimerRef.current) {
      window.clearTimeout(popupCloseTimerRef.current);
      popupCloseTimerRef.current = null;
    }

    setActiveThrow({
      throwId: incomingThrow.throwId,
      source: 'remote',
      launchConfig: incomingThrow.launchConfig,
      startedAt: Date.now(),
      playerIndex: incomingThrow.playerIndex,
    });
    setIsThrowing(true);
    setDesktopPinnedRemoteFrame(null);
    if (desktopThrowMaskTimerRef.current) {
      window.clearTimeout(desktopThrowMaskTimerRef.current);
      desktopThrowMaskTimerRef.current = null;
    }
    setDesktopThrowMaskPhase('showing');

    if (isMobileLayout) {
      setMobileThrowPopupOpen(true);
    }
  }, [incomingThrow, isMobileLayout]);

  useEffect(() => {
    if (remoteThrowWatchdogRef.current) {
      window.clearTimeout(remoteThrowWatchdogRef.current);
      remoteThrowWatchdogRef.current = null;
    }

    if (!isThrowing || activeThrow?.source !== 'remote') {
      return;
    }

    remoteThrowWatchdogRef.current = window.setTimeout(() => {
      setIsThrowing(false);
      setActiveThrow(null);
      setMobileThrowPopupOpen(false);
      setDesktopThrowMaskPhase('hidden');
      remoteThrowWatchdogRef.current = null;
    }, REMOTE_THROW_WATCHDOG_MS);

    return () => {
      if (remoteThrowWatchdogRef.current) {
        window.clearTimeout(remoteThrowWatchdogRef.current);
        remoteThrowWatchdogRef.current = null;
      }
    };
  }, [activeThrow, isThrowing]);

  useEffect(() => {
    if (!lastThrow) {
      return;
    }

    if (handledThrowResultIdRef.current === lastThrow.throwId) {
      return;
    }
    handledThrowResultIdRef.current = lastThrow.throwId;

    setLatestResult(lastThrow.result);

    const isRemoteResult = myPlayerIndex === -1 || lastThrow.playerIndex !== myPlayerIndex;

    if (isRemoteResult) {
      setIsThrowing(false);
      setActiveThrow(null);
      handledIncomingThrowIdRef.current = null;
      setDesktopPinnedRemoteFrame(lastThrow.finalFrame ?? null);
      if (desktopThrowMaskTimerRef.current) {
        window.clearTimeout(desktopThrowMaskTimerRef.current);
        desktopThrowMaskTimerRef.current = null;
      }
      setDesktopThrowMaskPhase('fading');
      desktopThrowMaskTimerRef.current = window.setTimeout(() => {
        setDesktopThrowMaskPhase('hidden');
        desktopThrowMaskTimerRef.current = null;
      }, DESKTOP_THROW_MASK_FADE_MS);

      if (isMobileLayout) {
        if (popupCloseTimerRef.current) {
          window.clearTimeout(popupCloseTimerRef.current);
        }
        popupCloseTimerRef.current = window.setTimeout(() => {
          setMobileThrowPopupOpen(false);
        }, MOBILE_REMOTE_RESULT_HOLD_MS);
      }

      return;
    }

    if (activeThrow?.source === 'remote' && activeThrow.throwId === lastThrow.throwId) {
      setIsThrowing(false);
      setActiveThrow(null);
      handledIncomingThrowIdRef.current = null;

      if (isMobileLayout) {
        if (popupCloseTimerRef.current) {
          window.clearTimeout(popupCloseTimerRef.current);
        }
        popupCloseTimerRef.current = window.setTimeout(() => {
          setMobileThrowPopupOpen(false);
        }, MOBILE_REMOTE_RESULT_HOLD_MS);
      }
    }
  }, [activeThrow, isMobileLayout, lastThrow, playerName, players]);

  const handleThrow = () => {
    if (!isMyTurn || gameState.throwsRemaining <= 0 || isThrowing) {
      return;
    }

    if (popupCloseTimerRef.current) {
      window.clearTimeout(popupCloseTimerRef.current);
      popupCloseTimerRef.current = null;
    }

    const throwId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const launchConfig = createThrowLaunchConfig();

    setLatestResult(null);
    setDesktopPinnedRemoteFrame(null);
    setDesktopThrowMaskPhase('hidden');
    if (desktopThrowMaskTimerRef.current) {
      window.clearTimeout(desktopThrowMaskTimerRef.current);
      desktopThrowMaskTimerRef.current = null;
    }
    localLatestFrameRef.current = null;
    setActiveThrow({ throwId, source: 'local', launchConfig, startedAt: Date.now() });
    setIsThrowing(true);
    setThrowToken((prev) => prev + 1);
    startThrow(throwId, launchConfig);

    if (isMobileLayout) {
      setMobileThrowPopupOpen(true);
    }
  };

  const handleThrowResult = (result: YutResult, finalFrame?: ThrowStateFrame) => {
    setLatestResult(result);

    if (activeThrow?.source === 'local') {
      const resolvedFinalFrame = finalFrame ?? localLatestFrameRef.current ?? undefined;
      submitThrowResult(result, activeThrow.throwId, resolvedFinalFrame);
    }

    if (isMobileLayout) {
      popupCloseTimerRef.current = window.setTimeout(() => {
        setMobileThrowPopupOpen(false);
      }, MOBILE_LOCAL_RESULT_HOLD_MS);
    }
  };

  const handleSettled = () => {
    setIsThrowing(false);
  };

  const handleLocalFrame = useCallback((frame: ThrowStateFrame) => {
    if (activeThrow?.source !== 'local') {
      return;
    }
    localLatestFrameRef.current = frame;
  }, [activeThrow]);

  const scheduleSimThrow = () => {
    setSimLaunchConfig(createThrowLaunchConfig());
    setSimThrowToken((prev) => prev + 1);
  };

  const startSimulation = () => {
    if (simTimerRef.current) {
      window.clearTimeout(simTimerRef.current);
      simTimerRef.current = null;
    }
    setSimStats({ '-1': 0, '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 });
    setSimCompleted(0);
    setSimTarget(200);
    simResultCountedTokenRef.current = 0;
    simSettledCountedTokenRef.current = 0;
    setSimRunning(true);
    setSimOpen(true);
    scheduleSimThrow();
  };

  const handleSimResult = useCallback((result: YutResult) => {
    if (simResultCountedTokenRef.current === simThrowToken) {
      return;
    }
    simResultCountedTokenRef.current = simThrowToken;
    setSimStats((prev) => ({
      ...prev,
      [String(result)]: (prev[String(result)] ?? 0) + 1,
    }));
  }, [simThrowToken]);

  const handleSimSettled = useCallback(() => {
    if (simSettledCountedTokenRef.current === simThrowToken) {
      return;
    }
    simSettledCountedTokenRef.current = simThrowToken;
    setSimCompleted((prev) => {
      const next = prev + 1;
      if (next >= simTarget) {
        setSimRunning(false);
      } else {
        simTimerRef.current = window.setTimeout(() => {
          scheduleSimThrow();
        }, 50);
      }
      return next;
    });
  }, [simTarget, simThrowToken]);

  const remoteFinalFrame = !isLastThrowByMe
    ? (lastThrow?.finalFrame ?? remoteThrowFrame?.frame ?? null)
    : null;
  const throwingDots = '.'.repeat(THROW_DOT_PATTERN[throwingDotStep]);
  const localLaunchConfig = activeThrow?.source === 'local' ? activeThrow.launchConfig : null;
  const isRemoteThrowing = isThrowing && activeThrow?.source === 'remote';
  const isThrowMaskVisible = desktopThrowMaskPhase !== 'hidden';
  const shouldRenderRemotePanel = activeThrow?.source === 'remote' || (!isMyTurn && !isLastThrowByMe);
  const desktopDisplayFrame = !isMobileLayout
    ? (desktopPinnedRemoteFrame ?? (shouldRenderRemotePanel ? remoteFinalFrame : null))
    : null;

  const renderRemotePanel = (sizeClass: string) => {
    if (isRemoteThrowing || isThrowMaskVisible || remoteFinalFrame) {
      const maskOpacityClass = desktopThrowMaskPhase === 'fading' ? 'opacity-0' : 'opacity-100';
      return (
        <div className={`relative ${sizeClass}`}>
          <YutThrowReplayScene
            frame={remoteFinalFrame}
            autoRotate={!isMobileLayout}
            isDarkMode={isDarkMode}
            className="h-full w-full"
          />
          {isThrowMaskVisible && (
            <div className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-500 ${maskOpacityClass}`}>
              <div className="absolute inset-0 rounded-[10px] bg-slate-900/20 backdrop-blur-[2px]" />
              <div className="absolute inset-0 flex items-center justify-center p-5">
                <div className="w-[78%] max-w-[320px] rounded-lg border border-white/25 bg-black/35 px-4 py-3 text-center shadow-md">
                  <p className="text-base font-semibold text-white">
                    {`${m.controls.opponentThrowing}${throwingDots}`}
                  </p>
                </div>
              </div>
            </div>
          )}
          {latestResult !== null && !isThrowMaskVisible && (
            <div className="pointer-events-none absolute bottom-2 left-1/2 z-30 -translate-x-1/2 rounded bg-black/55 px-2 py-1 text-xs text-white">
              {m.controls.opponentResult(m.board.yutNames[latestResult])}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className={`squircle-inner flex ${sizeClass} flex-col items-center justify-center rounded-[10px] border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-700 dark:bg-slate-900/50`}>
        <p className="text-lg font-bold text-slate-700 dark:text-slate-200">
          {latestResult !== null ? m.controls.opponentResult(m.board.yutNames[latestResult]) : m.controls.opponentWaitingResult}
        </p>
      </div>
    );
  };

  const renderDesktopThrowOverlay = () => {
    const shouldShowOverlay = shouldRenderRemotePanel || Boolean(desktopPinnedRemoteFrame);
    if (!shouldShowOverlay) {
      return null;
    }

    if (isThrowMaskVisible) {
      const maskOpacityClass = desktopThrowMaskPhase === 'fading' ? 'opacity-0' : 'opacity-100';
      return (
        <div className={`pointer-events-none absolute inset-0 z-30 transition-opacity duration-500 ${maskOpacityClass}`}>
          <SquareFit>
            <div className="relative h-full w-full overflow-hidden rounded-[10px]">
              <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-[2px]" />
              <div className="absolute inset-0 flex items-center justify-center p-6">
                <div className="w-[72%] max-w-[320px] rounded-lg border border-white/25 bg-black/35 px-4 py-3 text-center shadow-md">
                  <p className="text-base font-semibold text-white sm:text-lg">
                    {`${m.controls.opponentThrowing}${throwingDots}`}
                  </p>
                </div>
              </div>
            </div>
          </SquareFit>
        </div>
      );
    }

    if (latestResult !== null) {
      return (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center">
          <div className="rounded-md bg-black/60 px-3 py-1 text-sm font-semibold text-white">
            {m.controls.opponentResult(m.board.yutNames[latestResult])}
          </div>
        </div>
      );
    }

    return (
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center">
        <div className="rounded-md bg-black/45 px-3 py-1 text-sm font-semibold text-white">
          {m.controls.opponentWaitingResult}
        </div>
      </div>
    );
  };

  return (
    <>
      <Card className="h-full overflow-hidden bg-white/90 backdrop-blur dark:bg-slate-900/80">
        {isMobileLayout ? (
          <CardContent className="flex h-full min-h-0 flex-col gap-2 p-[10px] overflow-hidden">
            <div className="text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">{m.controls.currentTurn}</p>
              <p className="truncate text-lg font-bold text-blue-600 dark:text-blue-400">
                {currentPlayer ? `${currentPlayer.name}${isMyTurn ? ` ${m.controls.youSuffix}` : ''}` : m.controls.waitingPlayers}
              </p>
            </div>

            <Button
              onClick={isGameOver ? resetGame : handleThrow}
              disabled={!isGameOver && (isThrowing || !isMyTurn || gameState.throwsRemaining <= 0)}
              className="w-full"
            >
              {isGameOver
                ? m.controls.gameOver(winnerName)
                : isThrowing
                  ? m.controls.throwing
                  : (isMyTurn
                      ? (gameState.throwsRemaining > 0 ? m.controls.throwYut : m.controls.movePieces)
                      : m.controls.waiting)}
            </Button>

            <div className="squircle-inner flex-1 min-h-0 rounded-[10px] border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{m.controls.moves}</p>
              <div className="flex flex-wrap gap-1.5">
                {yutResults.length === 0 ? (
                  <span className="text-xs italic text-slate-400">{m.controls.none}</span>
                ) : (
                  yutResults.map((res, idx) => (
                    <Badge key={idx} variant="secondary">
                      {m.board.yutNames[res]}
                    </Badge>
                  ))
                )}
              </div>
            </div>

            {showDebugVisuals && (
              <Button onClick={startSimulation} variant="outline" size="sm" disabled={simRunning}>
                {m.controls.simRun}
              </Button>
            )}
          </CardContent>
        ) : (
          <CardContent className="grid h-full min-h-0 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3 p-[10px] overflow-hidden">
            <div className="min-h-0">
              <div className="relative h-full w-full">
                <SquareFit>
                  <YutThrowScene
                    throwToken={throwToken}
                    launchConfig={localLaunchConfig}
                    displayFrame={desktopDisplayFrame}
                    autoRotate={!isMobileLayout}
                    onResult={handleThrowResult}
                    onSettled={handleSettled}
                    onFrame={handleLocalFrame}
                    isDarkMode={isDarkMode}
                    showDebugVisuals={showDebugVisuals}
                    className="h-full w-full"
                  />
                </SquareFit>
                {renderDesktopThrowOverlay()}
              </div>
            </div>

            <div className="flex min-h-0 flex-col gap-2">
              <div className="text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">{m.controls.currentTurn}</p>
                <p className="truncate text-lg font-bold text-blue-600 dark:text-blue-400">
                  {currentPlayer ? `${currentPlayer.name}${isMyTurn ? ` ${m.controls.youSuffix}` : ''}` : m.controls.waitingPlayers}
                </p>
              </div>

              <Button
                onClick={isGameOver ? resetGame : handleThrow}
                disabled={!isGameOver && (isThrowing || !isMyTurn || gameState.throwsRemaining <= 0)}
                className="w-full"
              >
                {isGameOver
                  ? m.controls.gameOver(winnerName)
                  : isThrowing
                    ? m.controls.throwing
                    : (isMyTurn
                        ? (gameState.throwsRemaining > 0 ? m.controls.throwYut : m.controls.movePieces)
                        : m.controls.waiting)}
              </Button>

              <div className="squircle-inner flex-1 min-h-0 rounded-[10px] border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{m.controls.moves}</p>
                <div className="flex flex-wrap gap-1.5">
                  {yutResults.length === 0 ? (
                    <span className="text-xs italic text-slate-400">{m.controls.none}</span>
                  ) : (
                    yutResults.map((res, idx) => (
                      <Badge key={idx} variant="secondary">
                        {m.board.yutNames[res]}
                      </Badge>
                    ))
                  )}
                </div>
              </div>

              {showDebugVisuals && (
                <Button onClick={startSimulation} variant="outline" size="sm" disabled={simRunning}>
                  {m.controls.simRun}
                </Button>
              )}
            </div>
          </CardContent>
        )}
      </Card>

      <Dialog
        open={isMobileLayout && mobileThrowPopupOpen}
        onOpenChange={(open) => {
          setMobileThrowPopupOpen(open);
        }}
      >
        <DialogOverlay onClick={() => {}} />
        <DialogContent className="max-w-none p-3 sm:max-w-lg" hideCloseButton>
          <DialogHeader>
            <DialogTitle>{m.controls.throwDialogTitle}</DialogTitle>
            <DialogDescription>
              {isThrowing
                ? m.controls.throwDialogThrowing
                : (latestResult !== null ? m.controls.throwDialogResult(m.board.yutNames[latestResult]) : m.controls.throwDialogReading)}
            </DialogDescription>
          </DialogHeader>
          {isMobileLayout && (
            shouldRenderRemotePanel
              ? renderRemotePanel('mx-auto w-full max-w-[380px] aspect-square')
              : (
                <YutThrowScene
                  throwToken={throwToken}
                  launchConfig={localLaunchConfig}
                  autoRotate={!isMobileLayout}
                  onResult={handleThrowResult}
                  onSettled={handleSettled}
                  onFrame={handleLocalFrame}
                  isDarkMode={isDarkMode}
                  showDebugVisuals={showDebugVisuals}
                  className="mx-auto w-full max-w-[380px] aspect-square"
                />
              )
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={simOpen} onOpenChange={(open) => {
        setSimOpen(open);
        if (!open) {
          setSimRunning(false);
          if (simTimerRef.current) {
            window.clearTimeout(simTimerRef.current);
            simTimerRef.current = null;
          }
        }
      }}
      >
        <DialogContent className="max-w-xl p-3">
          <DialogHeader>
            <DialogTitle>{m.controls.simRun}</DialogTitle>
            <DialogDescription>
              {simRunning ? m.controls.simRunning(simCompleted, simTarget) : m.controls.simDone(simCompleted)}
            </DialogDescription>
          </DialogHeader>
          <YutThrowScene
            throwToken={simThrowToken}
            launchConfig={simLaunchConfig}
            onResult={handleSimResult}
            onSettled={handleSimSettled}
            isDarkMode={isDarkMode}
            showDebugVisuals={showDebugVisuals}
            className="mx-auto w-full max-w-[420px] aspect-square"
          />
          <div className="grid grid-cols-4 gap-2 text-xs">
            <div>도: {simStats['1']}</div>
            <div>개: {simStats['2']}</div>
            <div>걸: {simStats['3']}</div>
            <div>윷: {simStats['4']}</div>
            <div>모: {simStats['5']}</div>
            <div>빽도: {simStats['-1']}</div>
            <div>낙: {simStats['0']}</div>
            <div>합계: {simCompleted}</div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
