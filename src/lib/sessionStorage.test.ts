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
