import { afterEach, expect, it, vi } from 'vitest';

const seat = { roomCode: 'ABCD', playerName: 'Alex', playerAvatar: '🦊', isHost: true };
function deny(): never {
    throw new DOMException('Storage blocked', 'SecurityError');
}

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.resetModules();
});

it('boots when both storage getters throw and keeps a playable host in memory', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(deny);
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(deny);
    const { useGameStore } = await import('../store/gameStore');
    const { useLanguageStore } = await import('../store/languageStore');
    useGameStore.getState().setPlayerId('host');
    useGameStore.getState().setSessionData(seat);
    useLanguageStore.getState().toggleLanguage();
    expect(useGameStore.getState()).toMatchObject({ ...seat, playerId: 'host', persistence: 'memory' });
    useGameStore.getState().reset();
    expect(useGameStore.getState().roomCode).toBeNull();
});

it('restores a host in this tab when persistent storage is blocked', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(deny);
    const { useGameStore } = await import('../store/gameStore');
    useGameStore.getState().setPlayerId('host');
    useGameStore.getState().setSessionData(seat);
    vi.resetModules();
    const fresh = await import('../store/gameStore');
    expect(fresh.useGameStore.getState()).toMatchObject({ ...seat, playerId: 'host', persistence: 'tab' });
});

it('recovers the new seat after quota exhaustion and clears the fallback when writes recover', async () => {
    const { useGameStore } = await import('../store/gameStore');
    useGameStore.getState().setPlayerId('host');
    useGameStore.getState().setSessionData({ ...seat, roomCode: 'WXYZ' });
    const set = Storage.prototype.setItem;
    const quota = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
        if (this === localStorage) throw new DOMException('Full', 'QuotaExceededError');
        set.call(this, key, value);
    });
    useGameStore.getState().setSessionData(seat);
    const { useLanguageStore } = await import('../store/languageStore');
    useLanguageStore.getState().setLanguage('de');
    vi.resetModules();
    const fresh = await import('../store/gameStore');
    expect(fresh.useGameStore.getState()).toMatchObject({ ...seat, persistence: 'tab' });
    quota.mockRestore();
    fresh.useGameStore.getState().setSessionData(seat);
    expect(fresh.useGameStore.getState().persistence).toBe('browser');
    expect(sessionStorage.getItem('wolfgang_game_session')).toBeNull();
    fresh.useGameStore.getState().reset();
    expect(localStorage.getItem('wolfgang_game_session')).toBeNull();
});

it('exports and restores a legacy seat without renewing expiry or publishing state', async () => {
    const { saveSession, exportSeat, loadSession, importSeat, LANGUAGE_KEY, PLAYER_ID_KEY } = await import('./sessionStorage');
    saveSession({ ...seat, playerId: 'player_1_2_3_4' });
    localStorage.setItem(LANGUAGE_KEY, JSON.stringify({ state: { language: 'en' }, version: 0 }));
    const original = loadSession();
    const file = exportSeat()!;
    expect(JSON.parse(file)).toEqual({ format: 'wolfgang-seat', version: 1, seat: { ...seat, playerId: 'player_1_2_3_4', timestamp: original?.timestamp }, language: 'en' });
    localStorage.clear();
    localStorage.setItem('unrelated', 'keep');
    expect(importSeat(file)).toBe('imported');
    expect(loadSession()).toEqual(original);
    expect(localStorage.getItem(PLAYER_ID_KEY)).toBe('player_1_2_3_4');
    expect(localStorage.getItem(LANGUAGE_KEY)).toContain('"en"');
    expect(localStorage.getItem('unrelated')).toBe('keep');
    expect(importSeat(file)).toBe('imported');
    expect(loadSession()).toEqual(original);
    expect(importSeat(JSON.stringify({ ...JSON.parse(file), seat: { ...original, roomCode: 'WXYZ' } }))).toBe('conflict');
    expect(loadSession()).toEqual(original);
});

it('rejects expired, future, malformed or oversized data without changing storage', async () => {
    const { importSeat, loadSession } = await import('./sessionStorage');
    const data = { format: 'wolfgang-seat', version: 1, language: null, seat: { ...seat, playerId: 'player', timestamp: Date.now() } };
    expect(importSeat('invalid')).toBe('invalid');
    expect(importSeat(' '.repeat(16385))).toBe('invalid');
    for (const changes of [{ timestamp: 0 }, { timestamp: Date.now() + 100000 }, { roomCode: 'ZZI0' }, { playerId: '' }]) {
        expect(importSeat(JSON.stringify({ ...data, seat: { ...data.seat, ...changes } }))).toBe('invalid');
    }
    expect(loadSession()).toBeNull();
});

it('does not claim success when browser and tab storage are unavailable', async () => {
    const { importSeat, loadSession } = await import('./sessionStorage');
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(deny);
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(deny);
    const data = { format: 'wolfgang-seat', version: 1, language: null, seat: { ...seat, playerId: 'player', timestamp: Date.now() } };
    expect(importSeat(JSON.stringify(data))).toBe('unavailable');
    expect(loadSession()).toBeNull();
});

it.each(['malformed', 'expired'])('preserves a valid browser seat behind a %s tab record', async tab => {
    const { importSeat, loadSession, saveSession, exportSeat } = await import('./sessionStorage');
    saveSession({ ...seat, playerId: 'player_h3k134' });
    const file = exportSeat()!;
    saveSession({ ...seat, roomCode: 'WXYZ', playerId: 'player_1_2_3_4' });
    const original = localStorage.getItem('wolfgang_game_session');
    sessionStorage.setItem('wolfgang_game_session', tab === 'expired'
        ? JSON.stringify({ ...seat, playerId: 'player_h3k134', timestamp: Date.now() - 86400001 }) : tab);
    expect(importSeat(file)).toBe('conflict');
    expect(localStorage.getItem('wolfgang_game_session')).toBe(original);
    expect(loadSession()).toMatchObject({ roomCode: 'WXYZ', persistence: 'browser' });
});

it('retries a failed language write without replacing the seat or an existing preference', async () => {
    const { importSeat, loadSession, LANGUAGE_KEY } = await import('./sessionStorage');
    const data = { format: 'wolfgang-seat', version: 1, language: 'en', seat: { ...seat, playerId: 'player_ab3cd', timestamp: Date.now() - 1000 } };
    const set = Storage.prototype.setItem;
    const quota = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
        if (key === LANGUAGE_KEY) deny();
        set.call(this, key, value);
    });
    expect(importSeat(JSON.stringify(data))).toBe('imported');
    quota.mockRestore();
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
    expect(importSeat(JSON.stringify(data))).toBe('imported');
    expect(localStorage.getItem(LANGUAGE_KEY)).toContain('"en"');
    expect(importSeat(JSON.stringify({ ...data, language: 'de' }))).toBe('imported');
    expect(localStorage.getItem(LANGUAGE_KEY)).toContain('"en"');
    expect(loadSession()?.timestamp).toBe(data.seat.timestamp);
});

it('refuses inherited keys and field paths before saving an imported player ID', async () => {
    const { importSeat, loadSession, PLAYER_ID_KEY } = await import('./sessionStorage');
    for (const playerId of ['constructor', '__proto__', 'player.name', 'player/other', ' ']) {
        const data = { format: 'wolfgang-seat', version: 1, language: null, seat: { ...seat, playerId, timestamp: Date.now() } };
        expect(importSeat(JSON.stringify(data))).toBe('invalid');
        expect(localStorage.getItem(PLAYER_ID_KEY)).toBeNull();
        expect(loadSession()).toBeNull();
    }
});
