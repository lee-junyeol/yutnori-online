import React, { useEffect } from 'react';
import { GameBoard } from './components/ui/GameBoard';
import { GameControls } from './components/ui/GameControls';
import { PlayerInfo } from './components/ui/PlayerInfo';
import { Lobby } from './components/ui/Lobby';
import { useGameStore } from './store/gameStore';

import { Sun, Moon, Eye, EyeOff, Share2 } from 'react-feather';

function App() {
  const { roomId } = useGameStore();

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

  useEffect(() => {
    const metaThemeColor = document.querySelector("meta[name='theme-color']");
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      metaThemeColor?.setAttribute("content", "#111827");
    } else {
      document.documentElement.classList.remove('dark');
      metaThemeColor?.setAttribute("content", "#f9fafb");
    }
  }, [isDarkMode]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return (
    // [Layout Fix 1] fixed inset-0로 화면 고정, overflow-hidden으로 스크롤 원천 차단
    <div className="fixed inset-0 w-full bg-gray-50 dark:bg-gray-900 transition-colors duration-300 overflow-hidden flex flex-col">

      {/* Safe Area Wrapper */}
      <div className="flex-1 flex flex-col w-full h-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">

        {/* Top Right Controls (Absolute) - z-50 to stay on top */}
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
            >
              {showNodeNumbers ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          )}
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          {showCopied && (
            <div className="absolute top-12 right-0 bg-black/70 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
              Link copied!
            </div>
          )}
        </div>

        {/* Main Layout Area */}
        {/* [Layout Fix 2] flex-col로 수직 정렬, h-full 대신 flex-1로 공간 채움 */}
        <div className="flex-1 flex flex-col w-full min-h-0 relative">

          {!roomId ? (
            <div className="flex-1 flex items-center justify-center w-full p-4">
              <Lobby />
            </div>
          ) : (
            // Game Room Layout
            // p-4를 유지하되, 내부 요소들이 넘치지 않도록 gap 조절
            <div className="flex flex-col w-full h-full max-w-6xl mx-auto p-4 gap-4">

              {/* Header */}
              <div className="flex justify-center items-center flex-none min-h-[40px] z-10 pt-2 lg:pt-0">
                <h1 className="text-xl lg:text-3xl font-bold text-gray-800 dark:text-white truncate">
                  Yutnori (Room: {roomId})
                </h1>
              </div>

              {/* ---------------- MOBILE LAYOUT (Default) ---------------- */}
              <div className="lg:hidden flex-1 flex flex-col min-h-0 gap-4">

                {/* 2. Game Board (Flexible) */}
                {/* flex-1 min-h-0: The only element that shrinks */}
                <div className="flex-1 min-h-0 w-full flex items-center justify-center">
                  <div className="w-full h-full max-h-full aspect-square object-contain">
                    <GameBoard showNodeNumbers={showNodeNumbers} />
                  </div>
                </div>

                {/* 3. Controls (Fixed Height / Natural) */}
                <div className="flex-none z-10">
                  <div className="bg-white/50 dark:bg-black/20 rounded-lg p-1 backdrop-blur-sm">
                    <GameControls />
                  </div>
                </div>

                {/* 4. Player Info (Fixed Height / Natural) */}
                <div className="flex-none z-10 pb-[env(safe-area-inset-bottom)]">
                  <div className="bg-white/50 dark:bg-black/20 rounded-lg p-1 backdrop-blur-sm">
                    <PlayerInfo />
                  </div>
                </div>
              </div>

              {/* ---------------- DESKTOP LAYOUT (lg:flex) ---------------- */}
              <div className="hidden lg:flex flex-1 min-h-0 gap-6 w-full items-stretch">

                {/* 2. Game Board (Flexible) */}
                {/* 중앙 배치 및 자동 크기 조절 */}
                <div className="flex-1 min-h-0 flex items-center justify-center">
                  <div className="h-full w-full aspect-square max-h-full object-contain">
                    <GameBoard showNodeNumbers={showNodeNumbers} />
                  </div>
                </div>

                {/* 3. Sidebar (Controls + Info) */}
                {/* Width 고정, 높이는 부모(flex-1)를 따름 */}
                <div className="w-96 flex-none flex flex-col gap-4 h-full">

                  {/* Game Controls Area */}
                  {/* [Request] 'moves: none' 영역의 높이 확보를 위해 min-h 설정 */}
                  <div className="flex-none bg-white/50 dark:bg-black/20 rounded-xl p-4 backdrop-blur-sm shadow-sm min-h-[200px]">
                    <GameControls />
                  </div>

                  {/* Player Info Area */}
                  {/* 남는 세로 공간 차지 */}
                  <div className="flex-1 min-h-[200px] bg-white/50 dark:bg-black/20 rounded-xl p-4 backdrop-blur-sm shadow-sm overflow-y-auto">
                    <PlayerInfo />
                  </div>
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