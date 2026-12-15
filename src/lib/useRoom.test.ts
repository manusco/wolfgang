import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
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
