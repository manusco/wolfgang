export interface GameSession {
    roomCode: string;
    playerId: string;
    playerName: string;
    playerAvatar: string;
    isHost: boolean;
    timestamp: number;
}

const SESSION_KEY = 'wolfgang_game_session';
const SESSION_TIMEOUT = 1000 * 60 * 60 * 24;
export type Persistence = 'browser' | 'tab' | 'memory';

function read(key: string, store: 'sessionStorage' | 'localStorage') {
    // Even accessing the storage object can throw in private browsing.
    try { return window[store].getItem(key); }
    catch { return null; }
}

function remove(key: string, store: 'sessionStorage' | 'localStorage') {
    try { window[store].removeItem(key); }
    catch { /* The browser may have revoked access. */ }
}

export function readValue(key: string) {
    // A previous persistent value can be stale if a later write hit quota.
    return read(key, 'sessionStorage') ?? read(key, 'localStorage');
}

export function saveValue(key: string, value: string): Persistence {
    try {
        localStorage.setItem(key, value);
        remove(key, 'sessionStorage');
        return 'browser';
    } catch {
        try {
            sessionStorage.setItem(key, value);
            return 'tab';
        } catch {
            // Zustand still holds the seat while this page remains open.
            return 'memory';
        }
    }
}

export function clearValue(key: string) {
    remove(key, 'localStorage');
    remove(key, 'sessionStorage');
}

export function saveSession(session: Omit<GameSession, 'timestamp'>): Persistence {
    return saveValue(SESSION_KEY, JSON.stringify({ ...session, timestamp: Date.now() }));
}

export function loadSession(): (GameSession & { persistence: Persistence }) | null {
    const tab = read(SESSION_KEY, 'sessionStorage');
    const raw = tab ?? read(SESSION_KEY, 'localStorage');
    if (!raw) return null;
    try {
        const { roomCode, playerId, playerName, playerAvatar, isHost, timestamp } = JSON.parse(raw);
        if (!Number.isFinite(timestamp) || Date.now() - timestamp > SESSION_TIMEOUT ||
            typeof roomCode !== 'string' || !/^[A-HJ-NP-Z]{4}$/.test(roomCode) ||
            typeof playerId !== 'string' || !playerId || typeof playerName !== 'string' ||
            typeof playerAvatar !== 'string' || typeof isHost !== 'boolean') return null;
        return { roomCode, playerId, playerName, playerAvatar, isHost, timestamp, persistence: tab ? 'tab' : 'browser' };
    } catch {
        return null;
    }
}

export function clearSession(): void {
    clearValue(SESSION_KEY);
}
