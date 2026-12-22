import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useRoom } from './useRoom';
import { useGameStore } from '../store/gameStore';
import { loadSession } from './sessionStorage';

const { listen, unsubscribe } = vi.hoisted(() => ({ listen: vi.fn(), unsubscribe: vi.fn() }));
vi.mock('./firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), onSnapshot: listen }));

it('keeps the host seat through cached, offline and failed snapshots and cleans up on retry', () => {
    listen.mockReturnValue(unsubscribe);
    useGameStore.getState().setPlayerId('host');
    const { result, unmount } = renderHook(() => useRoom('ABCD', 'host'));
    const snapshot = {
        metadata: { fromCache: false }, exists: () => true,
        data: () => ({ id: 'ABCD', hostId: 'host', status: 'LOBBY', players: { host: { name: 'Max', avatar: 'X' } } }),
    };
    const [, , update, fail] = listen.mock.calls[0];
    act(() => update(snapshot));
    expect(result.current.game?.status).toBe('LOBBY');
    act(() => update({ metadata: { fromCache: true }, exists: () => false }));
    expect(result.current.issue).toBeNull();
    act(() => window.dispatchEvent(new Event('offline')));
    expect(result.current.issue).toBe('offline');
    act(() => fail());
    expect(result.current.issue).toBe('error');
    expect(loadSession()).toMatchObject({ isHost: true, playerId: 'host', roomCode: 'ABCD' });
    act(() => result.current.retry());
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    act(() => listen.mock.calls[1][2](snapshot));
    expect(result.current.game?.hostId).toBe('host');
    expect(result.current.issue).toBeNull();
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
    useGameStore.getState().reset();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    useGameStore.getState().reset();
});

const cached = { metadata: { fromCache: true }, exists: () => false };
function confirmed(code = 'ABCD') {
    return {
        metadata: { fromCache: false }, exists: () => true,
        data: () => ({ id: code, hostId: 'host', status: 'LOBBY', players: { host: { name: 'Max', avatar: 'X' } } }),
    };
}

it('allows a slow initial response, then limits the grace period for a lost stream', () => {
    vi.useFakeTimers();
    listen.mockReturnValue(unsubscribe);
    useGameStore.getState().setPlayerId('host');
    const { result, unmount } = renderHook(() => useRoom('ABCD', 'host'));
    const update = listen.mock.calls[0][2];
    act(() => { update(cached); vi.advanceTimersByTime(6000); });
    expect(result.current.issue).toBeNull();
    act(() => { update(cached); vi.advanceTimersByTime(2001); });
    expect(result.current.issue).toBe('offline');
    act(() => update(confirmed()));
    expect(result.current.issue).toBeNull();
    act(() => { update(cached); vi.advanceTimersByTime(2000); update(cached); vi.advanceTimersByTime(501); });
    expect(result.current.issue).toBe('offline');
    act(() => update(confirmed()));
    expect(result.current.issue).toBeNull();
    unmount();
});

it('refreshes after a suspended tab, ignores old callbacks and preserves seat identity', () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    listen.mockReturnValue(unsubscribe);
    useGameStore.getState().setPlayerId('host');
    const { result, unmount } = renderHook(() => useRoom('ABCD', 'host'));
    const old = listen.mock.calls[0][2];
    act(() => old(confirmed()));
    function leaveFor(ms: number) {
        act(() => {
            hidden.mockReturnValue(true);
            document.dispatchEvent(new Event('visibilitychange'));
            vi.advanceTimersByTime(ms);
            hidden.mockReturnValue(false);
            document.dispatchEvent(new Event('visibilitychange'));
        });
    }
    leaveFor(500);
    expect(listen).toHaveBeenCalledTimes(1);
    leaveFor(30000);
    expect(listen).toHaveBeenCalledTimes(2);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(result.current.game).toBeNull();
    act(() => listen.mock.calls[1][2](confirmed()));
    act(() => old(confirmed('WXYZ')));
    expect(loadSession()?.roomCode).toBe('ABCD');
    expect(result.current.game?.id).toBe('ABCD');
    const scheduled = vi.spyOn(window, 'setTimeout');
    const cleared = vi.spyOn(window, 'clearTimeout');
    act(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    expect(listen).toHaveBeenCalledTimes(3);
    const watchdog = scheduled.mock.calls.findIndex(([, delay]) => delay === 8000);
    expect(watchdog).toBeGreaterThanOrEqual(0);
    unmount();
    expect(cleared).toHaveBeenCalledWith(scheduled.mock.results[watchdog].value);
});

it('never shows stale controls after offline, even if a server callback was already queued', () => {
    listen.mockReturnValue(unsubscribe);
    useGameStore.getState().setPlayerId('host');
    const { result, unmount } = renderHook(() => useRoom('ABCD', 'host'));
    const update = listen.mock.calls[0][2];
    act(() => update(confirmed()));
    act(() => { window.dispatchEvent(new Event('offline')); update(confirmed()); });
    expect(result.current.issue).toBe('offline');
    act(() => window.dispatchEvent(new Event('online')));
    act(() => listen.mock.calls[1][2](confirmed()));
    expect(result.current.issue).toBeNull();
    unmount();
});


it('rejects a recovered player ID that is only an inherited map property', () => {
    listen.mockReturnValue(unsubscribe);
    const { result } = renderHook(() => useRoom('ABCD', 'constructor'));
    act(() => listen.mock.calls[0][2](confirmed()));
    expect(result.current.issue).toBe('outsider');
    expect(result.current.game).toBeNull();
});
