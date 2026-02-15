import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Share2, Sun, Moon, Eye, EyeOff } from 'react-feather';
import { GameBoard } from './components/ui/GameBoard';
import { GameControls } from './components/ui/GameControls';
import { PlayerInfo } from './components/ui/PlayerInfo';
import { WaitingPiecesDock } from './components/ui/WaitingPiecesDock';
import { Lobby } from './components/ui/Lobby';
import { useGameStore } from './store/gameStore';
import { Button } from './components/shadcn/ui/button';
import { Card } from './components/shadcn/ui/card';
import { useI18n } from './i18n';

const BoardFrame: React.FC<{
  children: React.ReactNode;
  minSize?: number;
  dock?: React.ReactNode;
  dockOffsetPx?: number;
}> = ({ children, minSize = 200, dock, dockOffsetPx = 8 }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(minSize);
  const [dockHeight, setDockHeight] = useState(0);
  const hasDock = Boolean(dock);

  useLayoutEffect(() => {
    if (!hasDock || !dockRef.current) {
      setDockHeight(0);
      return undefined;
    }

    const dockEl = dockRef.current;
    const updateDockHeight = () => {
      setDockHeight(Math.ceil(dockEl.getBoundingClientRect().height));
    };

    updateDockHeight();
    const observer = new ResizeObserver(updateDockHeight);
    observer.observe(dockEl);
    window.addEventListener('resize', updateDockHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateDockHeight);
    };
  }, [dock, hasDock]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const update = () => {
      const reservedHeight = hasDock ? (dockOffsetPx + dockHeight) : 0;
      const heightBudget = Math.max(0, host.clientHeight - reservedHeight);
      const next = Math.max(minSize, Math.floor(Math.min(host.clientWidth, heightBudget)));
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
  }, [dockHeight, dockOffsetPx, hasDock, minSize]);

  return (
    <div ref={hostRef} className="grid h-full w-full place-items-center overflow-visible">
      <div
        className="relative shrink-0"
        style={{ width: `${size}px`, height: `${size + (hasDock ? (dockOffsetPx + dockHeight) : 0)}px` }}
      >
        <div className="absolute left-0 top-0" style={{ width: `${size}px`, height: `${size}px` }}>
          {children}
        </div>
        {hasDock && (
          <div
            ref={dockRef}
            className="absolute left-1/2 z-20 w-full -translate-x-1/2 pointer-events-auto"
            style={{ top: `${size + dockOffsetPx}px` }}
          >
            {dock}
          </div>
        )}
      </div>
    </div>
  );
};

function App() {
  const { roomId, leaveRoom, requestRoomSync, connectToServer } = useGameStore();
  const { locale, toggleLocale, m } = useI18n();

  const [isDarkMode, setIsDarkMode] = React.useState(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  const [showNodeNumbers, setShowNodeNumbers] = React.useState(false);
  const [showCopied, setShowCopied] = React.useState(false);
  const [isDesktopLayout, setIsDesktopLayout] = React.useState(() => window.innerWidth >= 1024);

  const handleShare = () => {
    if (!roomId) {
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    const shareUrl = url.toString();

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setShowCopied(true);
        setTimeout(() => setShowCopied(false), 2000);
      }).catch(() => {
        prompt('Copy this link:', shareUrl);
      });
    } else {
      prompt('Copy this link:', shareUrl);
    }
  };

  useLayoutEffect(() => {
    const statusBarMeta = document.getElementById('status-bar') as HTMLMetaElement | null;
    const iosStatusBarStyle = document.getElementById('ios-status-bar-style') as HTMLMetaElement | null;
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      statusBarMeta?.setAttribute('content', '#020617');
      iosStatusBarStyle?.setAttribute('content', 'black-translucent');
    } else {
      document.documentElement.classList.remove('dark');
      statusBarMeta?.setAttribute('content', '#f1f5f9');
      iosStatusBarStyle?.setAttribute('content', 'default');
    }
  }, [isDarkMode]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    connectToServer();
  }, [connectToServer]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const handler = (event: MediaQueryListEvent) => {
      setIsDesktopLayout(event.matches);
    };
    setIsDesktopLayout(media.matches);
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    let disposed = false;

    const requestWakeLock = async () => {
      if (disposed) return;
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;

      try {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => {
          if (!disposed && document.visibilityState === 'visible') {
            void requestWakeLock();
          }
        });
      } catch {
        // Ignore failures (unsupported browser, permissions, low battery mode, etc.)
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      } else if (wakeLock) {
        wakeLock.release().catch(() => {});
        wakeLock = null;
      }
    };

    void requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLock) {
        wakeLock.release().catch(() => {});
        wakeLock = null;
      }
    };
  }, []);

  useEffect(() => {
    const handleBeforeUnload = () => {
      leaveRoom();
    };
    const handlePageHide = (event: PageTransitionEvent) => {
      if (!event.persisted) {
        leaveRoom();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [leaveRoom]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestRoomSync();
      }
    };
    const handleFocus = () => {
      requestRoomSync();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [requestRoomSync]);

  return (
    <div className="fixed inset-0 flex w-full flex-col overflow-hidden bg-slate-100 transition-colors duration-300 dark:bg-slate-950">
      <div className="flex h-full w-full flex-1 flex-col pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]">
        {!roomId && (
        <div className="absolute right-[calc(0.75rem+env(safe-area-inset-right))] top-[calc(0.75rem+env(safe-area-inset-top))] z-50 hidden gap-2 lg:flex">
          {roomId && (
            <Button onClick={handleShare} variant="secondary" size="icon" title={m.app.copyInviteLink} className="rounded-full">
              <Share2 size={16} />
            </Button>
          )}

          {roomId && (
            <Button
              onClick={() => setShowNodeNumbers(!showNodeNumbers)}
              variant="secondary"
              size="icon"
              className="rounded-full"
              title={showNodeNumbers ? m.app.hideNodeLabels : m.app.showNodeLabels}
            >
              {showNodeNumbers ? <EyeOff size={16} /> : <Eye size={16} />}
            </Button>
          )}

          <Button onClick={() => setIsDarkMode(!isDarkMode)} variant="secondary" size="icon" className="rounded-full">
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
          </Button>

          {showCopied && (
            <div className="absolute right-0 top-12 rounded bg-black/70 px-2 py-1 text-xs text-white">
              {m.app.linkCopied}
            </div>
          )}
          <Button onClick={toggleLocale} variant="secondary" size="icon" className="rounded-full" title={m.app.toggleLocale}>
            {locale === 'en' ? 'KO' : 'EN'}
          </Button>
        </div>
        )}

        <div className="relative flex min-h-0 w-full flex-1 flex-col">
          {!roomId ? (
            <div className="flex w-full flex-1 flex-col p-4 lg:items-center lg:justify-center">
              <div className="mb-3 flex flex-none items-center justify-end gap-2 lg:hidden">
                <Button onClick={() => setIsDarkMode(!isDarkMode)} variant="secondary" size="icon" className="h-8 w-8 rounded-full">
                  {isDarkMode ? <Sun size={14} /> : <Moon size={14} />}
                </Button>
                <Button onClick={toggleLocale} variant="secondary" size="icon" className="h-8 w-8 rounded-full text-[11px]" title={m.app.toggleLocale}>
                  {locale === 'en' ? 'KO' : 'EN'}
                </Button>
              </div>
              <div className="flex w-full flex-1 items-center justify-center">
                <Lobby />
              </div>
            </div>
          ) : (
            <div className="mx-auto flex h-full w-full max-w-7xl flex-col gap-4 p-4">
              {!isDesktopLayout && (
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
                <Card className="flex-none border-slate-200 bg-white/90 p-[10px] dark:border-slate-700 dark:bg-slate-900/80">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                      {`방: ${roomId}`}
                    </h1>
                    <div className="flex items-center gap-1.5">
                      {roomId && (
                      <Button onClick={handleShare} variant="secondary" size="icon" title={m.app.copyInviteLink} className="h-8 w-8 rounded-full">
                        <Share2 size={14} />
                      </Button>
                    )}
                      {roomId && (
                        <Button
                          onClick={() => setShowNodeNumbers(!showNodeNumbers)}
                          variant="secondary"
                          size="icon"
                          className="h-8 w-8 rounded-full"
                          title={showNodeNumbers ? m.app.hideNodeLabels : m.app.showNodeLabels}
                        >
                          {showNodeNumbers ? <EyeOff size={14} /> : <Eye size={14} />}
                        </Button>
                      )}
                      <Button onClick={() => setIsDarkMode(!isDarkMode)} variant="secondary" size="icon" className="h-8 w-8 rounded-full">
                        {isDarkMode ? <Sun size={14} /> : <Moon size={14} />}
                      </Button>
                      <Button onClick={toggleLocale} variant="secondary" size="icon" className="h-8 w-8 rounded-full text-[11px]" title={m.app.toggleLocale}>
                        {locale === 'en' ? 'KO' : 'EN'}
                      </Button>
                    </div>
                  </div>
                  {showCopied && (
                    <div className="pt-2 text-right">
                      <span className="rounded bg-black/70 px-2 py-1 text-xs text-white">{m.app.linkCopied}</span>
                    </div>
                  )}
                </Card>

                <Card className="min-h-0 flex-1 border-slate-200 bg-white/80 p-5 dark:border-slate-700 dark:bg-slate-900/70">
                  <div className="h-full min-h-0">
                    <BoardFrame dock={<WaitingPiecesDock />} dockOffsetPx={14}>
                        <div className="aspect-square h-full w-full">
                          <GameBoard showNodeNumbers={showNodeNumbers} />
                        </div>
                      </BoardFrame>
                  </div>
                </Card>

                <div className="grid flex-none grid-cols-2 gap-3">
                  <Card className="h-[240px] border-slate-200 bg-white/80 p-[10px] dark:border-slate-700 dark:bg-slate-900/70">
                    <div className="h-full min-h-0 overflow-hidden">
                      <PlayerInfo />
                    </div>
                  </Card>

                  <div className="h-[240px] min-h-0 overflow-hidden">
                    <GameControls showDebugVisuals={showNodeNumbers} />
                  </div>
                </div>
                </div>
              )}

              {isDesktopLayout && (
                <Card className="flex min-h-[64px] flex-none items-center justify-between border-slate-200 bg-white/90 px-4 py-2 dark:border-slate-700 dark:bg-slate-900/80">
                  <h1 className="truncate text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {m.app.roomTitle(roomId)}
                  </h1>
                  <div className="flex items-center gap-2">
                    {roomId && (
                      <Button onClick={handleShare} variant="secondary" size="icon" title={m.app.copyInviteLink} className="rounded-full">
                        <Share2 size={16} />
                      </Button>
                    )}
                    {roomId && (
                      <Button
                        onClick={() => setShowNodeNumbers(!showNodeNumbers)}
                        variant="secondary"
                        size="icon"
                        className="rounded-full"
                        title={showNodeNumbers ? m.app.hideNodeLabels : m.app.showNodeLabels}
                      >
                        {showNodeNumbers ? <EyeOff size={16} /> : <Eye size={16} />}
                      </Button>
                    )}
                    <Button onClick={() => setIsDarkMode(!isDarkMode)} variant="secondary" size="icon" className="rounded-full">
                      {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
                    </Button>
                    <Button onClick={toggleLocale} variant="secondary" size="icon" className="rounded-full" title={m.app.toggleLocale}>
                      {locale === 'en' ? 'KO' : 'EN'}
                    </Button>
                  </div>
                </Card>
              )}

              {isDesktopLayout && (
                <div className="grid min-h-0 flex-1 gap-3 grid-cols-[minmax(400px,1fr)_minmax(360px,0.95fr)]">
                  <Card className="flex min-h-0 border-slate-200 bg-white/80 p-[10px] dark:border-slate-700 dark:bg-slate-900/70">
                    <div className="h-full w-full min-h-0">
                        <BoardFrame minSize={400} dock={<WaitingPiecesDock />} dockOffsetPx={14}>
                          <div className="aspect-square h-full w-full">
                            <GameBoard showNodeNumbers={showNodeNumbers} />
                          </div>
                        </BoardFrame>
                    </div>
                  </Card>

                  <div className="grid min-h-0 h-full grid-rows-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
                    <div className="min-h-0">
                      <GameControls showDebugVisuals={showNodeNumbers} />
                    </div>

                    <Card className="flex min-h-0 border-slate-200 bg-white/80 p-[10px] dark:border-slate-700 dark:bg-slate-900/70">
                      <div className="h-full w-full">
                        <PlayerInfo />
                      </div>
                    </Card>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
