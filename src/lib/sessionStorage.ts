export interface GameSession {
    roomCode: string;
    playerId: string;
    playerName: string;
    playerAvatar: string;
    isHost: boolean;
    timestamp: number;
}

const SESSION_KEY = 'wolfgang_game_session';
const nested = import.meta.env.BASE_URL !== '/';
export const PLAYER_ID_KEY = nested ? 'wolfgang.playerId' : 'playerId';
export const LANGUAGE_KEY = nested ? 'wolfgang.language-storage' : 'language-storage';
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

export function validateSession(raw: unknown): GameSession | null {
    if (!raw || typeof raw !== 'object') return null;
    const { roomCode, playerId, playerName, playerAvatar, isHost, timestamp } = raw as GameSession;
    if (!Number.isFinite(timestamp) || timestamp > Date.now() ||
        Date.now() - timestamp > SESSION_TIMEOUT ||
        typeof roomCode !== 'string' || !/^[A-HJ-NP-Z]{4}$/.test(roomCode) ||
        typeof playerId !== 'string' || !playerId || playerId.length > 1500 ||
        typeof playerName !== 'string' || playerName.length > 1000 ||
        typeof playerAvatar !== 'string' || playerAvatar.length > 1000 ||
        typeof isHost !== 'boolean') return null;
    return { roomCode, playerId, playerName, playerAvatar, isHost, timestamp };
}

export function loadSession(): (GameSession & { persistence: Persistence }) | null {
    for (const store of ['sessionStorage', 'localStorage'] as const) {
        const raw = read(SESSION_KEY, store);
        if (!raw) continue;
        try {
            const seat = validateSession(JSON.parse(raw));
            if (seat) return { ...seat, persistence: store === 'sessionStorage' ? 'tab' : 'browser' };
        } catch { /* A damaged tab record must not hide a valid browser seat. */ }
    }
    return null;
}

function readLanguage(): 'de' | 'en' | null {
    for (const store of ['sessionStorage', 'localStorage'] as const) {
        try {
            const language = JSON.parse(read(LANGUAGE_KEY, store) || 'null')?.state?.language;
            if (language === 'de' || language === 'en') return language;
        } catch { /* Keep looking for a valid preference. */ }
    }
    return null;
}

export function exportSeat(): string | null {
    const seat = loadSession();
    if (!seat) return null;
    return JSON.stringify({ format: 'wolfgang-seat', version: 1, seat: validateSession(seat), language: readLanguage() });
}

export type ImportSeatResult = 'imported' | 'conflict' | 'invalid' | 'unavailable';

export function importSeat(raw: string): ImportSeatResult {
    if (raw.length > 16384) return 'invalid';
    let seat: GameSession | null;
    let language: unknown;
    try {
        const parsed = JSON.parse(raw);
        if (parsed?.format !== 'wolfgang-seat' || parsed.version !== 1) return 'invalid';
        seat = validateSession(parsed.seat);
        language = parsed.language;
        if (language !== null && language !== 'de' && language !== 'en') return 'invalid';
    } catch { return 'invalid'; }
    // The lobby reuses this ID as a single Firestore map key on later joins.
    if (!seat || !/^[A-Za-z0-9_-]+$/.test(seat.playerId) ||
        seat.playerId in Object.prototype || /^__.*__$/.test(seat.playerId)) return 'invalid';
    const existing = loadSession();
    if (existing) {
        if (existing.playerId !== seat.playerId || existing.roomCode !== seat.roomCode) return 'conflict';
    } else {
        const persistence = saveValue(SESSION_KEY, JSON.stringify(seat));
        if (persistence === 'memory') return 'unavailable';
        const restored = loadSession();
        if (restored?.roomCode !== seat.roomCode || restored.playerId !== seat.playerId) return 'unavailable';
        saveValue(PLAYER_ID_KEY, seat.playerId);
    }
    if (!readLanguage() && language) saveValue(LANGUAGE_KEY, JSON.stringify({ state: { language }, version: 0 }));
    return 'imported';
}

export function clearSession(): void {
    clearValue(SESSION_KEY);
}
