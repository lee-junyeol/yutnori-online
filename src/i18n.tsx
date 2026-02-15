import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type Locale = 'en' | 'ko';

type Messages = {
  app: {
    copyInviteLink: string;
    showNodeLabels: string;
    hideNodeLabels: string;
    linkCopied: string;
    roomTitle: (roomId: string) => string;
    toggleLocale: string;
  };
  lobby: {
    title: string;
    description: string;
    roomId: string;
    enterRoomId: string;
    generateRoomId: string;
    copyInviteLink: string;
    linkCopied: string;
    playerName: string;
    yourName: string;
    joinGame: string;
    statsButton: string;
    statsTitle: string;
    statsDescription: string;
    statsTotal: (total: number) => string;
    statsExpected: string;
  };
  controls: {
    currentTurn: string;
    waitingPlayers: string;
    youSuffix: string;
    gameOver: (winnerName: string) => string;
    throwing: string;
    throwYut: string;
    movePieces: string;
    waiting: string;
    moves: string;
    none: string;
    lastThrow: (result: string) => string;
    throwDialogTitle: string;
    throwDialogThrowing: string;
    throwDialogResult: (result: string) => string;
    throwDialogReading: string;
    opponentThrowing: string;
    remoteFramePending: string;
    opponentWaitingResult: string;
    opponentResult: (result: string) => string;
    simRun: string;
    simRunning: (current: number, total: number) => string;
    simDone: (total: number) => string;
  };
  board: {
    waitingPlayers: string;
    start: string;
    yutNames: Record<number, string>;
    nodeNames: Record<number, string>;
  };
  player: {
    score: string;
    piece: string;
    finished: string;
    node: (id: number) => string;
    selectPiece: string;
    selectMove: string;
    noMoves: string;
  };
};

const messages: Record<Locale, Messages> = {
  en: {
    app: {
      copyInviteLink: 'Copy Invite Link',
      showNodeLabels: 'Show Node Labels',
      hideNodeLabels: 'Hide Node Labels',
      linkCopied: 'Link copied!',
      roomTitle: (roomId) => `Yutnori (Room: ${roomId})`,
      toggleLocale: 'Switch Language',
    },
    lobby: {
      title: 'Yutnori Online',
      description: 'Join with the same Room ID to start playing together.',
      roomId: 'Room ID',
      enterRoomId: 'Enter Room ID',
      generateRoomId: 'Generate Room ID',
      copyInviteLink: 'Copy Invite Link',
      linkCopied: 'Link copied!',
      playerName: 'Player Name',
      yourName: 'Your Name',
      joinGame: 'Join Game',
      statsButton: 'Stats',
      statsTitle: 'Yut Throw Statistics',
      statsDescription: 'Accumulated result ratios from your play history.',
      statsTotal: (total) => `Total throws: ${total}`,
      statsExpected: 'Expected',
    },
    controls: {
      currentTurn: 'Current Turn',
      waitingPlayers: 'Waiting for players...',
      youSuffix: '(You)',
      gameOver: (winnerName) => `Game Over! ${winnerName} Wins! (Play Again)`,
      throwing: 'Throwing...',
      throwYut: 'Throw Yut',
      movePieces: 'Move Pieces',
      waiting: 'Waiting...',
      moves: 'Moves',
      none: 'None',
      lastThrow: (result) => `Last throw: ${result}`,
      throwDialogTitle: 'Throw Yut',
      throwDialogThrowing: 'Throwing...',
      throwDialogResult: (result) => `Result: ${result}`,
      throwDialogReading: 'Reading result...',
      opponentThrowing: 'Opponent is throwing...',
      remoteFramePending: 'Waiting for synced throw frames...',
      opponentWaitingResult: 'Waiting for the result.',
      opponentResult: (result) => `Result: ${result}`,
      simRun: 'Run 200 Sim',
      simRunning: (current, total) => `Simulation running... ${current}/${total}`,
      simDone: (total) => `Simulation complete (${total})`,
    },
    board: {
      waitingPlayers: 'Waiting for players...',
      start: 'Start',
      yutNames: {
        [-1]: 'Back-Do',
        [0]: 'Nak',
        [1]: 'Do',
        [2]: 'Gae',
        [3]: 'Geol',
        [4]: 'Yut',
        [5]: 'Mo',
      },
      nodeNames: {
        1: 'Do', 2: 'Gae', 3: 'Geol', 4: 'Yut', 5: 'Mo',
        6: 'BackDo', 7: 'BackGae', 8: 'BackGeol', 9: 'BackYut', 10: 'BackMo',
        11: 'JjiDo', 12: 'JjiGae', 13: 'JjiGeol', 14: 'JjiYut', 15: 'JjiMo',
        16: 'NalDo', 17: 'NalGae', 18: 'NalGeol', 19: 'NalYut', 20: 'ChamMeogi',
        21: 'MoDo', 22: 'MoGae', 23: 'Bang', 24: 'SokYut', 25: 'SokMo',
        26: 'BackMoDo', 27: 'BackMoGae', 28: 'BangSugi', 29: 'AnJji',
      },
    },
    player: {
      score: 'Score',
      piece: 'Piece',
      finished: 'Finished',
      node: (id) => `Node ${id}`,
      selectPiece: 'Select Piece',
      selectMove: 'Select Move',
      noMoves: 'No moves available',
    },
  },
  ko: {
    app: {
      copyInviteLink: '초대 링크 복사',
      showNodeLabels: '칸 번호 보기',
      hideNodeLabels: '칸 번호 숨기기',
      linkCopied: '링크가 복사되었습니다!',
      roomTitle: (roomId) => `윷놀이 (방: ${roomId})`,
      toggleLocale: '언어 전환',
    },
    lobby: {
      title: '윷놀이 온라인',
      description: '같은 Room ID로 접속해 함께 게임을 시작하세요.',
      roomId: 'Room ID',
      enterRoomId: 'Room ID 입력',
      generateRoomId: 'Room ID 생성',
      copyInviteLink: '초대 링크 복사',
      linkCopied: '링크가 복사되었습니다!',
      playerName: '플레이어 이름',
      yourName: '이름 입력',
      joinGame: '게임 참가',
      statsButton: '통계',
      statsTitle: '윷 던지기 통계',
      statsDescription: '지금까지 플레이한 결과 비율입니다.',
      statsTotal: (total) => `총 던지기: ${total}회`,
      statsExpected: '기댓값',
    },
    controls: {
      currentTurn: '현재 턴',
      waitingPlayers: '플레이어를 기다리는 중...',
      youSuffix: '(나)',
      gameOver: (winnerName) => `게임 종료! ${winnerName} 승리! (다시 하기)`,
      throwing: '던지는 중...',
      throwYut: '윷 던지기',
      movePieces: '말 이동하기',
      waiting: '대기 중...',
      moves: '이동 가능 결과',
      none: '없음',
      lastThrow: (result) => `최근 결과: ${result}`,
      throwDialogTitle: '윷 던지기',
      throwDialogThrowing: '던지는 중입니다.',
      throwDialogResult: (result) => `결과: ${result}`,
      throwDialogReading: '결과 판정 중입니다.',
      opponentThrowing: '상대가 윷을 던지는 중...',
      remoteFramePending: '동기화 프레임 수신 대기 중...',
      opponentWaitingResult: '결과를 기다리는 중입니다.',
      opponentResult: (result) => `결과: ${result}`,
      simRun: '200회 시뮬레이션',
      simRunning: (current, total) => `시뮬레이션 진행 중... ${current}/${total}`,
      simDone: (total) => `시뮬레이션 완료 (${total}회)`,
    },
    board: {
      waitingPlayers: '플레이어를 기다리는 중...',
      start: '시작',
      yutNames: {
        [-1]: '빽도',
        [0]: '낙',
        [1]: '도',
        [2]: '개',
        [3]: '걸',
        [4]: '윷',
        [5]: '모',
      },
      nodeNames: {
        1: '도', 2: '개', 3: '걸', 4: '윷', 5: '모',
        6: '뒷도', 7: '뒷개', 8: '뒷걸', 9: '뒷윷', 10: '뒷모',
        11: '찌도', 12: '찌개', 13: '찌걸', 14: '찌윷', 15: '찌모',
        16: '날도', 17: '날개', 18: '날걸', 19: '날윷', 20: '참먹이',
        21: '모도', 22: '모개', 23: '방', 24: '속윷', 25: '속모',
        26: '뒷모도', 27: '뒷모개', 28: '방수기', 29: '안찌',
      },
    },
    player: {
      score: '점수',
      piece: '말',
      finished: '도착',
      node: (id) => `${id}번 칸`,
      selectPiece: '말 선택',
      selectMove: '이동 선택',
      noMoves: '이동 가능 결과가 없습니다',
    },
  },
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  m: Messages;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('ui_locale') : null;
    return saved === 'ko' || saved === 'en' ? saved : 'en';
  });

  useEffect(() => {
    window.localStorage.setItem('ui_locale', locale);
  }, [locale]);

  const value = useMemo<I18nContextValue>(() => ({
    locale,
    setLocale,
    toggleLocale: () => setLocale((prev) => (prev === 'en' ? 'ko' : 'en')),
    m: messages[locale],
  }), [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return context;
};
