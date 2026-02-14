import React, { useState } from 'react';
import { BarChart2, RefreshCw, Share2 } from 'react-feather';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../shadcn/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../shadcn/ui/card';
import { Input } from '../shadcn/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../shadcn/ui/dialog';
import { useI18n } from '../../i18n';
import { captureEvent } from '../../lib/posthog';

export const Lobby: React.FC = () => {
  const { joinRoom, connectToServer, joinError, clearJoinError, throwStats } = useGameStore();
  const { m } = useI18n();
  const [roomId, setRoomId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [showCopied, setShowCopied] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);

  const statOrder: Array<-1 | 0 | 1 | 2 | 3 | 4 | 5> = [1, 2, 3, 4, 5, -1, 0];
  const expectedRatio: Record<string, string> = {
    '1': '14.94%',
    '2': '30.88%',
    '3': '33.86%',
    '4': '11.95%',
    '5': '2.99%',
    '-1': '4.98%',
    '0': '0.4%',
  };
  const toPercent = (count: number) => {
    if (throwStats.total === 0) return '0.0%';
    return `${((count / throwStats.total) * 100).toFixed(1)}%`;
  };

  React.useEffect(() => {
    connectToServer();

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setRoomId(roomParam);
    }
  }, [connectToServer]);

  const generateRandomRoomId = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 12; i += 1) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setRoomId(result);
    captureEvent('lobby_room_id_generated');
  };

  const handleShare = () => {
    if (!roomId) {
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    const shareUrl = url.toString();

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        captureEvent('lobby_invite_link_copied', { room_id: roomId });
        setShowCopied(true);
        setTimeout(() => setShowCopied(false), 2000);
      }).catch(() => {
        prompt('Copy this link:', shareUrl);
      });
    } else {
      prompt('Copy this link:', shareUrl);
    }
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (roomId && playerName) {
      captureEvent('lobby_join_submitted', { room_id: roomId });
      joinRoom(roomId, playerName);
    }
  };

  return (
    <div className="flex w-full justify-center">
      <Card className="w-full max-w-md border-slate-200 bg-white/95 shadow-lg dark:border-slate-700 dark:bg-slate-900/90">
        <CardHeader className="p-[10px] pb-0">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-3xl text-amber-700 dark:text-amber-500">{m.lobby.title}</CardTitle>
            <Button type="button" variant="outline" size="icon" onClick={() => setStatsOpen(true)} title={m.lobby.statsButton} className="squircle-inner rounded-[10px]">
              <BarChart2 size={16} />
            </Button>
          </div>
          <CardDescription className="text-left">{m.lobby.description}</CardDescription>
        </CardHeader>

        <CardContent className="p-[10px] pt-[10px]">
          <form onSubmit={handleJoin} className="flex flex-col gap-[10px]">
            <div>
              <label htmlFor="room-id" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{m.lobby.roomId}</label>
              <div className="flex gap-[10px]">
                <Input
                  id="room-id"
                  value={roomId}
                  onChange={(e) => {
                    setRoomId(e.target.value);
                    if (joinError) clearJoinError();
                  }}
                  placeholder={m.lobby.enterRoomId}
                  className="squircle-inner rounded-[10px]"
                  required
                />
                <Button type="button" variant="outline" size="icon" onClick={generateRandomRoomId} title={m.lobby.generateRoomId} className="squircle-inner h-10 w-10 shrink-0 rounded-[10px]">
                  <RefreshCw size={16} />
                </Button>
                <Button type="button" variant="outline" size="icon" onClick={handleShare} title={m.lobby.copyInviteLink} className="squircle-inner h-10 w-10 shrink-0 rounded-[10px]">
                  <Share2 size={16} />
                </Button>
              </div>
              {showCopied && (
                <p className="mt-1 text-right text-xs text-emerald-600 dark:text-emerald-400">{m.lobby.linkCopied}</p>
              )}
            </div>

            <div>
              <label htmlFor="player-name" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{m.lobby.playerName}</label>
              <Input
                id="player-name"
                value={playerName}
                onChange={(e) => {
                  setPlayerName(e.target.value);
                  if (joinError) clearJoinError();
                }}
                placeholder={m.lobby.yourName}
                className="squircle-inner rounded-[10px]"
                required
              />
            </div>

            {joinError && (
              <p className="squircle-inner rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {joinError}
              </p>
            )}

            <Button type="submit" className="squircle-inner w-full rounded-[10px]">{m.lobby.joinGame}</Button>
          </form>
        </CardContent>
      </Card>

      <Dialog open={statsOpen} onOpenChange={setStatsOpen}>
        <DialogOverlay onClick={() => setStatsOpen(false)} />
        <DialogContent className="max-w-md p-[10px]" onDismiss={() => setStatsOpen(false)}>
          <DialogHeader>
            <DialogTitle>{m.lobby.statsTitle}</DialogTitle>
            <DialogDescription>{m.lobby.statsDescription}</DialogDescription>
          </DialogHeader>

          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{m.lobby.statsTotal(throwStats.total)}</p>

          <div className="mb-1 grid grid-cols-[minmax(0,1fr)_64px_72px_84px] gap-x-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>결과</span>
            <span className="text-center">횟수</span>
            <span className="text-center">실제</span>
            <span className="text-center">{m.lobby.statsExpected}</span>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_64px_72px_84px] gap-x-2 gap-y-1 text-sm tabular-nums">
            {statOrder.map((value) => {
              const key = String(value);
              const count = throwStats.counts[key] ?? 0;
              return (
                <React.Fragment key={key}>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{m.board.yutNames[value]}</span>
                  <span className="text-center text-slate-600 dark:text-slate-400">{count}</span>
                  <span className="text-center text-slate-500 dark:text-slate-500">{toPercent(count)}</span>
                  <span className="text-center text-slate-500 dark:text-slate-500">{expectedRatio[key]}</span>
                </React.Fragment>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
