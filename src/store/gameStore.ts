import { create } from 'zustand';
import { GameState } from '../types';
import { saveSession, loadSession, clearSession, GameSession } from '../lib/sessionStorage';

type Seat = Omit<GameSession, 'timestamp' | 'playerId'>;

interface GameStore {
    game: GameState | null;
    playerId: string | null;
    roomCode: string | null;
    playerName: string | null;
    playerAvatar: string | null;
    isHost: boolean;
    setGame: (game: GameState) => void;
    setPlayerId: (id: string) => void;
    setSessionData: (data: Seat) => void;
    reset: () => void;
}

const initialSession = loadSession();
const empty = { game: null, roomCode: null, playerName: null, playerAvatar: null, isHost: false };

export const useGameStore = create<GameStore>((set, get) => ({
    ...empty,
    ...initialSession,
    playerId: initialSession?.playerId || localStorage.getItem('playerId'),

    setGame: (game) => {
        const { playerId, setSessionData } = get();
        if (!playerId || !game.players[playerId]) return;
        const player = game.players[playerId];
        setSessionData({
            roomCode: game.id,
            playerName: player.name,
            playerAvatar: player.avatar,
            isHost: game.hostId === playerId,
        });
        set({ game });
    },

    setPlayerId: (id) => {
        localStorage.setItem('playerId', id);
        set({ playerId: id });
    },

    setSessionData: (data) => {
        const { playerId } = get();
        if (!playerId) return;
        saveSession({ ...data, playerId });
        set(data);
    },

    reset: () => {
        clearSession();
        set(empty);
    },
}));
