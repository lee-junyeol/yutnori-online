import React, { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { RefreshCw, Share2 } from 'react-feather';

export const Lobby: React.FC = () => {
    const { joinRoom, connectToServer } = useGameStore();
    const [roomId, setRoomId] = useState('');
    const [playerName, setPlayerName] = useState('');
    const [showCopied, setShowCopied] = useState(false);

    // Auto-connect on mount (or could be manual)
    React.useEffect(() => {
        connectToServer();

        // Check for room ID in URL
        const params = new URLSearchParams(window.location.search);
        const roomParam = params.get('room');
        if (roomParam) {
            setRoomId(roomParam);
        }
    }, [connectToServer]);

    const generateRandomRoomId = () => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let result = '';
        for (let i = 0; i < 12; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        setRoomId(result);
    };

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

    const handleJoin = (e: React.FormEvent) => {
        e.preventDefault();
        if (roomId && playerName) {
            joinRoom(roomId, playerName);
        }
    };

    return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-gray-100 dark:bg-gray-900 transition-colors duration-300">
            <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-lg w-full max-w-md transition-colors duration-300">
                <h1 className="text-3xl font-bold text-center mb-6 text-amber-800 dark:text-amber-500">Yutnori Online</h1>

                <form onSubmit={handleJoin} className="flex flex-col gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Room ID</label>
                        <div className="relative">
                            <input
                                type="text"
                                value={roomId}
                                onChange={(e) => setRoomId(e.target.value)}
                                className="w-full px-4 py-2 pr-20 border rounded focus:ring-2 focus:ring-amber-500 outline-none dark:bg-gray-700 dark:border-gray-600 dark:text-white transition-colors"
                                placeholder="Enter Room Name"
                                required
                            />
                            <div className="absolute right-2 top-1/2 transform -translate-y-1/2 flex gap-1">
                                <button
                                    type="button"
                                    onClick={generateRandomRoomId}
                                    className="p-1 text-gray-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                                    title="Generate Random Room ID"
                                >
                                    <RefreshCw size={18} />
                                </button>
                                <button
                                    type="button"
                                    onClick={handleShare}
                                    className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                    title="Copy Invite Link"
                                >
                                    <Share2 size={18} />
                                </button>
                            </div>
                        </div>
                        {showCopied && (
                            <p className="text-xs text-green-600 dark:text-green-400 mt-1 text-right">Link copied!</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Player Name</label>
                        <input
                            type="text"
                            value={playerName}
                            onChange={(e) => setPlayerName(e.target.value)}
                            className="w-full px-4 py-2 border rounded focus:ring-2 focus:ring-amber-500 outline-none dark:bg-gray-700 dark:border-gray-600 dark:text-white transition-colors"
                            placeholder="Your Name"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        className="w-full py-3 bg-amber-600 text-white font-bold rounded hover:bg-amber-700 dark:bg-amber-700 dark:hover:bg-amber-600 transition-colors"
                    >
                        Join Game
                    </button>
                </form>
            </div>
        </div>
    );
};
