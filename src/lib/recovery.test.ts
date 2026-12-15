import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../store/gameStore';
import { loadSession } from './sessionStorage';
import { joinGame, startGame, createGame, removeLobbyPlayer } from './gameService';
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
    deleteField: () => 'deleted',
    getDoc: () => ({ exists: () => true, data: () => room }),
    runTransaction: (_db: unknown, fn: (transaction: typeof tx) => unknown) => fn(tx),
}));

afterEach(() => {
    useGameStore.getState().reset();
    vi.resetAllMocks();
});

describe('seat recovery', () => {
    it('requires the host to review a changed mode, new arrival or same-size replacement before dealing', async () => {
        const players = Object.fromEntries(['host', 'a', 'b', 'c'].map(id => [id, { ...room.players.host, id, name: id }]));
        const lobby: GameState = { ...room, players, status: 'LOBBY' };
        const replacement = { ...players.c, id: 'guest' };
        const changed = [
            { ...lobby, mode: 'THE_ACCUSED' },
            { ...lobby, players: { ...players, guest: replacement } },
            { ...lobby, players: { host: players.host, a: players.a, b: players.b, guest: replacement } },
            { ...lobby, players: { ...players, c: { ...players.c, name: 'New person' } } },
        ];
        for (const current of changed) {
            tx.get.mockResolvedValue({ exists: () => true, data: () => current });
            await expect(startGame(lobby, 'host')).rejects.toThrow('Lobby changed');
        }
        expect(tx.update).not.toHaveBeenCalled();
        tx.get.mockResolvedValue({ exists: () => true, data: () => ({
            ...lobby, players: Object.fromEntries(Object.entries(players).reverse()),
        }) });
        await startGame(lobby, 'host');
        expect(tx.update).toHaveBeenCalledOnce();
    });

    it('removes only a reviewed guest seat while still in the lobby', async () => {
        const players = { ...room.players, guest: { ...room.players.host, id: 'guest', name: 'Sam' } };
        const lobby: GameState = { ...room, status: 'LOBBY', players };
        tx.get.mockResolvedValue({ exists: () => true, data: () => lobby });
        await expect(removeLobbyPlayer(lobby, 'host', 'host')).rejects.toThrow();
        await expect(removeLobbyPlayer(lobby, 'guest', 'host')).rejects.toThrow();
        await expect(removeLobbyPlayer(lobby, 'host', 'missing')).rejects.toThrow();
        tx.get.mockResolvedValue({ exists: () => true, data: () => ({ ...lobby, status: 'NIGHT' }) });
        await expect(removeLobbyPlayer(lobby, 'host', 'guest')).rejects.toThrow();
        tx.get.mockResolvedValue({ exists: () => true, data: () => ({
            ...lobby, players: { ...players, guest: { ...players.guest, name: 'Finn' } },
        }) });
        await expect(removeLobbyPlayer(lobby, 'host', 'guest')).rejects.toThrow('Lobby changed');
        expect(tx.update).not.toHaveBeenCalled();
        tx.get.mockResolvedValue({ exists: () => true, data: () => lobby });
        await removeLobbyPlayer(lobby, 'host', 'guest');
        expect(tx.update).toHaveBeenCalledWith(undefined, { 'players.guest': 'deleted' });
    });
    it.each([
        [4, 'CLASSIC', 'NIGHT', true, 0],
        [5, 'CLASSIC', 'NIGHT', false, 0],
        [6, 'CLASSIC', 'NIGHT', false, 1],
        [7, 'CLASSIC', 'NIGHT', false, 1],
        [4, 'THE_ACCUSED', 'DAY', false, 0],
        [4, 'BLITZ_WOLF', 'NIGHT', false, 0],
    ] as const)('deals the opening for %i people in %s', async (size, mode, status, protectedOpening, witches) => {
        const players = { ...room.players };
        for (let i = 1; i < size; i++) players[i] = { ...room.players.host, id: String(i) };
        const lobby: GameState = { ...room, players, mode, status: 'LOBBY' };
        tx.get.mockResolvedValue({ exists: () => true, data: () => lobby });
        await startGame(lobby, 'host');
        const patch = tx.update.mock.calls[0][1];
        expect(patch).toMatchObject({ status, dayCount: status === 'DAY' ? 1 : 0, 'nightActions.protectedOpening': protectedOpening });
        expect(Object.values(patch).filter(r => r === 'WITCH')).toHaveLength(witches);
        expect(Object.values(patch).filter(r => r === 'HUNTER')).toHaveLength(0);
        expect(Object.values(patch).filter(r => r === 'SEER')).toHaveLength(mode === 'CLASSIC' ? 1 : 0);
        if (mode === 'THE_ACCUSED') expect(Object.keys(players)).toContain(patch.accusedPlayerId);
    });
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
        await expect(startGame({ ...room, status: 'LOBBY' }, 'host')).rejects.toThrow('Game already started');
        expect(tx.update).not.toHaveBeenCalled();
    });

    it('starts a full Classic table with a preparation gate, one hunter and one witch', async () => {
        const players = { ...room.players };
        for (let i = 0; i < 7; i++) players[i] = { ...room.players.host, id: String(i) };
        const lobby: GameState = { ...room, players, status: 'LOBBY' };
        tx.get.mockResolvedValue({ exists: () => true, data: () => lobby });
        await startGame(lobby, 'host');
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
