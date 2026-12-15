import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../store/gameStore';
import { loadSession } from './sessionStorage';
import { joinGame, startGame, createGame } from './gameService';
import type { GameState } from '../types';

const { tx, room } = vi.hoisted(() => ({
    tx: { get: vi.fn(), update: vi.fn(), set: vi.fn() },
    room: { id: 'ABCD', hostId: 'host', status: 'NIGHT', mode: 'CLASSIC', dayVotes: {}, dayCount: 0,
        phaseEndTime: 0, hunterDeath: null, winner: null,
        nightActions: {
            wolfVotes: {}, witchHealUsed: false, witchPoisonUsed: false,
            witchSaved: false, witchPoisoned: null, seerCheck: null,
        }, players: {
        host: { id: 'host', name: 'Max', avatar: 'X', role: 'WOLF', isAlive: true },
    } } as GameState,
}));
vi.mock('./firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
    doc: vi.fn(),
    getDoc: () => ({ exists: () => true, data: () => room }),
    runTransaction: (_db: unknown, fn: (transaction: typeof tx) => unknown) => fn(tx),
}));

afterEach(() => {
    useGameStore.getState().reset();
    vi.resetAllMocks();
});

describe('seat recovery', () => {
    it('saves host identity synchronously from the first confirmed snapshot', () => {
        const store = useGameStore.getState();
        store.setPlayerId('host');
        store.setGame(room);
        expect(loadSession()).toMatchObject({ roomCode: 'ABCD', playerId: 'host', playerName: 'Max', isHost: true });
    });

    it('returns to an active seat without changing its role or name', async () => {
        tx.get.mockResolvedValue({ exists: () => true, data: () => room });
        await expect(joinGame('ABCD', 'host', 'Other', 'Y')).resolves.toBe(true);
        expect(tx.update).not.toHaveBeenCalled();
    });

    it('rejects new players after start and prevents a second start', async () => {
        tx.get.mockResolvedValue({ exists: () => true, data: () => room });
        await expect(joinGame('ABCD', 'other', 'Other', 'Y')).rejects.toThrow('Game already started');
        await expect(startGame('ABCD', 'host')).rejects.toThrow('Game already started');
        expect(tx.update).not.toHaveBeenCalled();
    });

    it('starts a full Classic table with a preparation gate, one hunter and one witch', async () => {
        const players = { ...room.players };
        for (let i = 0; i < 7; i++) players[i] = { ...room.players.host, id: String(i) };
        tx.get.mockResolvedValue({ exists: () => true, data: () => ({ ...room, players, status: 'LOBBY' }) });
        await startGame('ABCD', 'host');
        const patch = tx.update.mock.calls[0][1];
        expect(patch).toMatchObject({ status: 'NIGHT', phaseEndTime: 0, 'nightActions.ready': {}, 'nightActions.readySince': expect.any(Number) });
        expect(Object.values(patch).filter(r => r === 'HUNTER')).toHaveLength(1);
        expect(Object.values(patch).filter(r => r === 'WITCH')).toHaveLength(1);
    });

    it('does not replace another host when a code collides', async () => {
        tx.get.mockResolvedValueOnce({ exists: () => true }).mockResolvedValueOnce({ exists: () => false });
        const code = await createGame('host', 'Max', 'X');
        expect(tx.get).toHaveBeenCalledTimes(2);
        expect(tx.set).toHaveBeenCalledWith(undefined, expect.objectContaining({ id: code, hostId: 'host' }));
    });
});

it('assigns a distinct avatar when a guest leaves the choice automatic', async () => {
    const host = { ...room.players.host, avatar: '🦊' };
    tx.get.mockResolvedValue({ exists: () => true, data: () => ({ ...room, players: { host }, status: 'LOBBY' }) });
    await joinGame('ABCD', 'guest', 'Kim', '');
    expect(tx.update.mock.calls[0][1]['players.guest'].avatar).toBe('🐼');
});
