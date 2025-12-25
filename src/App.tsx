import React, { useEffect } from 'react';
import { GameBoard } from './components/ui/GameBoard';
import { GameControls } from './components/ui/GameControls';
import { PlayerInfo } from './components/ui/PlayerInfo';
import { Lobby } from './components/ui/Lobby';
import { useGameStore } from './store/gameStore';

import { Sun, Moon, Eye, EyeOff, Share2 } from 'react-feather';

function App() {
  const { roomId } = useGameStore();

  // Initialize dark mode from system preference
  const [isDarkMode, setIsDarkMode] = React.useState(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  const [showNodeNumbers, setShowNodeNumbers] = React.useState(false);
  const [showCopied, setShowCopied] = React.useState(false);

  const handleShare = () => {
    if (!roomId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    const shareUrl = url.toString();

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setShowCopied(true);
        setTimeout(() => setShowCopied(false), 2000);
      }).catch(() => {
        prompt("Copy this link:", shareUrl);
      });
    } else {
      prompt("Copy this link:", shareUrl);
    }
  };


  // Listen for system preference changes
  useEffect(() => {
    const metaThemeColor = document.querySelector("meta[name='theme-color']");

    if (isDarkMode) {
      // 1. HTML 클래스 변경 (Tailwind)
      document.documentElement.classList.add('dark');
      // 2. 브라우저 상단바/하단바 색상 변경 (Safari/Chrome) -> Dark Color
      metaThemeColor?.setAttribute("content", "#111827"); // bg-gray-900 색상
    } else {
      // 1. HTML 클래스 변경
      document.documentElement.classList.remove('dark');
      // 2. 브라우저 상단바/하단바 색상 변경 -> Light Color
      metaThemeColor?.setAttribute("content", "#f9fafb"); // bg-gray-50 색상
    }
  }, [isDarkMode]);
  // Listen for system preference changes
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return (
    // Outer container: Full bleed background
    <div className="h-[100dvh] w-full bg-gray-50 dark:bg-gray-900 transition-colors duration-300 relative overflow-hidden flex flex-col">
      {/* Content Container: Safe Area Padding */}
      <div className="flex-1 flex flex-col w-full h-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">

        {/* Global Toggles & Share - Positioned relative to safe area */}
        <div className="absolute top-[calc(1rem+env(safe-area-inset-top))] right-[calc(1rem+env(safe-area-inset-right))] flex gap-2 z-50">
          {roomId && (
            <button
              onClick={handleShare}
              className="p-2 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
              title="Copy Invite Link"
            >
              <Share2 size={20} />
            </button>
          )}
          {roomId && (
            <button
              onClick={() => setShowNodeNumbers(!showNodeNumbers)}
              className="p-2 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
              aria-label="Toggle Node Numbers"
              title={showNodeNumbers ? "Hide Node Numbers" : "Show Node Numbers"}
            >
              {showNodeNumbers ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          )}
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
            aria-label="Toggle Dark Mode"
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          {showCopied && (
            <div className="absolute top-12 right-0 bg-black/70 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
              Link copied!
            </div>
          )}
        </div>

        {/* Main Content */}
        <div className="flex-1 flex flex-col w-full h-full">
          {!roomId ? (
            <div className="flex-1 flex items-center justify-center w-full p-4">
              <Lobby />
            </div>
          ) : (
            <div className="flex flex-col w-full h-full max-w-6xl mx-auto p-4 gap-2 lg:gap-8 pt-16 lg:pt-4">
              {/* Header */}
              <div className="flex justify-center items-center flex-shrink-0 min-h-[40px]">
                <h1 className="text-xl lg:text-4xl font-bold text-gray-800 dark:text-white">
                  Yutnori (Room: {roomId})
                </h1>
              </div>

              {/* Mobile Layout (Vertical Flex) - Visible below lg */}
              <div className="flex flex-col flex-1 min-h-0 lg:hidden gap-2">
                {/* Board Area - Flexible, shrinks to fit */}
                <div className="flex-1 flex items-center justify-center min-h-0">
                  <div className="w-full max-w-[500px] aspect-square max-h-full object-contain">
                    <GameBoard showNodeNumbers={showNodeNumbers} />
                  </div>
                </div>

                {/* Bottom Split View (Controls + Players) */}
                <div className="flex flex-row gap-2 h-[45%] min-h-[220px] flex-shrink-0">
                  <div className="flex-1 min-w-0">
                    <GameControls />
                  </div>
                  <div className="flex-1 min-w-0 overflow-y-auto">
                    <PlayerInfo />
                  </div>
                </div>
              </div>

              {/* Desktop Layout (Standard) - Visible from lg up */}
              <div className="hidden lg:flex flex-col flex-1 min-h-0 gap-4 w-full">
                <div className="flex-1 flex flex-row gap-8 items-center justify-center min-h-0">
                  <div className="flex-1 flex justify-center max-w-[500px] max-h-full aspect-square">
                    <GameBoard showNodeNumbers={showNodeNumbers} />
                  </div>
                  <div className="w-80 flex-shrink-0 h-full flex flex-col">
                    <GameControls />
                  </div>
                </div>
                <div className="w-full flex-shrink-0">
                  <PlayerInfo />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
