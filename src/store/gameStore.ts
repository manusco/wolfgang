import { create } from 'zustand';
import { GameState } from '../types';
import { saveSession, loadSession, clearSession, GameSession, Persistence, readValue, saveValue, PLAYER_ID_KEY } from '../lib/sessionStorage';

type Seat = Omit<GameSession, 'timestamp' | 'playerId'>;

interface GameStore {
    game: GameState | null;
    persistence: Persistence;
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
    persistence: 'browser',
    ...initialSession,
    playerId: initialSession?.playerId || readValue(PLAYER_ID_KEY),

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
        set({ playerId: id, persistence: saveValue(PLAYER_ID_KEY, id) });
    },

    setSessionData: (data) => {
        const { playerId } = get();
        if (!playerId) return;
        const persistence = saveSession({ ...data, playerId });
        set({ ...data, persistence });
    },

    reset: () => {
        clearSession();
        set(empty);
    },
}));
