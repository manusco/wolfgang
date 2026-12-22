import { afterAll, describe, expect, it, vi } from 'vitest';
import { deleteDoc, deleteField, doc, getDocFromServer, setDoc, terminate, updateDoc } from 'firebase/firestore';
import { db } from '../src/lib/firebase';
import { createGame, joinGame, startGame, subscribeToGame } from '../src/lib/gameService';
import { play } from '../src/lib/phaseService';
import { changeRound } from '../src/lib/round';
import type { GameMode, GameState } from '../src/types';

// Fail closed: the test never initializes the application's real Firebase config.
vi.mock('../src/lib/firebase', async () => {
    const { initializeApp } = await import('firebase/app');
    const { getFirestore, connectFirestoreEmulator } = await import('firebase/firestore');
    const address = process.env.FIRESTORE_EMULATOR_HOST;
    if (!address || !/^127\.0\.0\.1:[0-9]+$/.test(address)) throw new Error('Loopback Firestore emulator required');
    const port = Number(address.split(':')[1]);
    const firestore = getFirestore(initializeApp({ projectId: 'demo-wolfgang', apiKey: 'demo-key' }));
    connectFirestoreEmulator(firestore, '127.0.0.1', port);
    return { db: firestore };
});

afterAll(() => terminate(db));
const ids = ['host', 'alice', 'bob', 'claire'];
async function read(code: string): Promise<GameState> {
    const snapshot = await getDocFromServer(doc(db, 'games', code));
    expect(snapshot.exists()).toBe(true);
    return snapshot.data() as GameState;
}
async function lobby(mode: GameMode = 'CLASSIC', seats = ids) {
    const code = await createGame(seats[0], seats[0], '', mode);
    // Real transaction retries must retain each competing seat.
    await Promise.all(seats.slice(1).map(id => joinGame(code, id, id, '')));
    const room = await read(code);
    expect(Object.keys(room.players).sort()).toEqual([...seats].sort());
    return room;
}
async function live(room: GameState) {
    await startGame(room, room.hostId);
    const dealt = await read(room.id);
    await Promise.all(Object.keys(dealt.players).map(id => changeRound(dealt, id, 'ready')));
    const active = await read(room.id);
    expect(active.phaseEndTime).toBeGreaterThan(Date.now());
    return active;
}

describe('real Firestore multiplayer migration invariants', () => {
    it('assigns correct roles in every mode and preserves an existing active seat and history', async () => {
        const modes: GameMode[] = ['CLASSIC', 'BLITZ_WOLF', 'ONE_SHOT_SEER', 'THE_ACCUSED', 'SURVIVAL_SPRINT'];
        for (const mode of modes) {
            const room = await lobby(mode);
            await expect(startGame(room, 'alice')).rejects.toThrow('Host only');
            await expect(joinGame(room.id, 'new', ' ALICE ', '')).rejects.toThrow('Name taken');
            const active = await live(room);
            expect(active.status).toBe(['THE_ACCUSED', 'SURVIVAL_SPRINT'].includes(mode) ? 'DAY' : 'NIGHT');
            expect(Object.values(active.players).filter(p => p.role === 'WOLF')).toHaveLength(1);
            expect(Object.values(active.players).filter(p => p.role === 'SEER')).toHaveLength(['CLASSIC', 'ONE_SHOT_SEER'].includes(mode) ? 1 : 0);
            await expect(joinGame(room.id, 'alice', 'Changed', '')).resolves.toBe(true);
            await expect(joinGame(room.id, 'new', 'New', '')).rejects.toThrow('Game already started');
            expect(await read(room.id)).toEqual(active);
        }
    });

    it('synchronizes real subscriptions, simultaneous night actions and ballots, then reopens the same room', async () => {
        const room = await lobby();
        let active = await live(room);
        const wolf = Object.values(active.players).find(p => p.role === 'WOLF')!;
        const seer = Object.values(active.players).find(p => p.role === 'SEER')!;
        const villager = Object.values(active.players).find(p => p.role === 'VILLAGER')!;
        const observed = new Promise<GameState>((resolve, reject) => {
            const timer = setTimeout(() => { unsubscribe(); reject(new Error('Subscription timeout')); }, 15000);
            const unsubscribe = subscribeToGame(room.id, state => {
                if (state.nightActions.seerCheck !== wolf.id || state.nightActions.wolfVotes[wolf.id] !== villager.id) return;
                clearTimeout(timer); unsubscribe(); resolve(state);
            }, problem => { if (problem === 'error') { clearTimeout(timer); unsubscribe(); reject(Error(problem)); } });
        });
        await expect(play(active, villager.id, 'inspect', wolf.id)).rejects.toThrow('Invalid');
        await Promise.all([play(active, wolf.id, 'hunt', villager.id), play(active, seer.id, 'inspect', wolf.id)]);
        expect((await observed).nightActions.checks?.[seer.id][0].wolf).toBe(true);
        await expect(play(active, wolf.id, 'hunt', villager.id)).rejects.toThrow('Invalid');
        await Promise.all([play(active, room.hostId), play(active, room.hostId)]);
        active = await read(room.id);
        expect(active.status).toBe('DAY');
        expect(active.dayCount).toBe(1);
        expect(Object.values(active.players).every(p => p.isAlive)).toBe(true);
        // Shift the actual stored timer to an open voting interval so this suite
        // exercises transactions without waiting through the production discussion.
        await updateDoc(doc(db, 'games', room.id), { phaseEndTime: Date.now() + 20000 });
        active = await read(room.id);
        await Promise.all(Object.values(active.players).map(p => play(active, p.id, 'vote', p.id === wolf.id ? villager.id : wolf.id)));
        expect(Object.keys((await read(room.id)).dayVotes)).toHaveLength(4);
        await expect(play(active, wolf.id, 'vote', seer.id)).rejects.toThrow('Invalid');
        await Promise.all([play(active, room.hostId), play(active, room.hostId)]);
        const ended = await read(room.id);
        expect(ended.status).toBe('GAMEOVER');
        expect(ended.winner).toBe('VILLAGERS');
        expect(ended.players[wolf.id].isAlive).toBe(false);
        expect(ended.nightActions.history).toHaveLength(2);
        expect(ended.dayVotes).toEqual({});
        await expect(play(active, wolf.id, 'vote', seer.id)).rejects.toThrow('Phase changed');
        await changeRound(ended, 'alice', 'joinNext');
        expect((await read(room.id)).nightActions.rematch?.alice).toBe(true);
        await expect(changeRound(ended, 'alice', 'rematch')).rejects.toThrow('Cannot reopen');
        await changeRound(ended, room.hostId, 'rematch');
        const reopened = await read(room.id);
        expect(reopened.status).toBe('LOBBY');
        expect(reopened.id).toBe(room.id);
        expect(Object.keys(reopened.players).sort()).toEqual(ids.slice().sort());
        expect(Object.values(reopened.players).every(p => p.isAlive && p.role === 'VILLAGER')).toBe(true);
    });

    it('resolves a tied vote on an older active room and preserves roles on reconnect', async () => {
        const seats = [...ids, 'dave', 'ellie', 'frank', 'gail'];
        const room = await lobby('CLASSIC', seats);
        await startGame(room, room.hostId);
        const ref = doc(db, 'games', room.id);
        const dealt = await read(room.id);
        const roles = Object.values(dealt.players).map(p => p.role).sort();
        expect(roles).toEqual(['HUNTER', 'SEER', 'VILLAGER', 'VILLAGER', 'VILLAGER', 'WITCH', 'WOLF', 'WOLF']);
        // Pre-readiness rooms had an active deadline but no ready marker.
        await updateDoc(ref, { status: 'DAY', dayCount: 1, phaseEndTime: Date.now() + 30000,
            'nightActions.ready': deleteField(), 'nightActions.readySince': deleteField(),
            'nightActions.protectedOpening': deleteField() });
        const legacy = await read(room.id);
        expect(legacy.nightActions.readySince).toBeUndefined();
        await expect(joinGame(room.id, 'alice', 'New name', '')).resolves.toBe(true);
        expect(await read(room.id)).toEqual(legacy);
        // Six jury members and both finalists create an even 4-4 vote.
        const votersForHost = ['alice', 'bob', 'claire', 'dave'];
        const votersForAlice = ['host', 'ellie', 'frank', 'gail'];
        // Split batches to leave ample margin for emulator transaction retries.
        await Promise.all(votersForHost.map(id => play(legacy, id, 'vote', 'host')));
        await Promise.all(votersForAlice.map(id => play(legacy, id, 'vote', 'alice')));
        await play(legacy, room.hostId);
        const defense = await read(room.id);
        expect(defense.nightActions.defense?.finalists).toEqual(['alice', 'host']);
        expect(defense.dayVotes).toEqual({});
        expect(defense.players).toEqual(legacy.players);
        await expect(play(legacy, 'bob', 'vote', 'host')).rejects.toThrow('Phase changed');
        await updateDoc(ref, { phaseEndTime: Date.now() + 12000 });
        const jury = await read(room.id);
        await expect(play(jury, 'alice', 'vote', 'host')).rejects.toThrow('Invalid');
        await expect(play(jury, 'bob', 'vote', 'claire')).rejects.toThrow('Invalid');
        await Promise.all(['bob', 'claire', 'dave'].map(id => play(jury, id, 'vote', 'host')));
        await Promise.all(['ellie', 'frank', 'gail'].map(id => play(jury, id, 'vote', 'host')));
        await play(jury, room.hostId);
        const resolved = await read(room.id);
        expect(resolved.players.host.isAlive).toBe(false);
        expect(resolved.nightActions.defense).toBeNull();
        expect(resolved.nightActions.history?.[0].juryTally).toEqual({ host: 6 });
        expect(Object.values(resolved.players).map(p => p.role).sort()).toEqual(roles);
    });

    it('retains a legacy room shape and applies checked-in rules to real writes', async () => {
        const room = await lobby();
        // This is the original minimal lobby schema, with no newer optional history or readiness fields.
        expect(room.nightActions.history).toBeUndefined();
        expect(room.nightActions.readySince).toBeUndefined();
        await expect(joinGame(room.id, 'alice', 'Other', '')).resolves.toBe(true);
        expect(await read(room.id)).toEqual(room);
        const ref = doc(db, 'games', room.id);
        await expect(updateDoc(ref, { unexpected: true })).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(updateDoc(ref, { status: 'invalid' })).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(deleteDoc(ref)).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(setDoc(doc(db, 'other', 'test'), { secret: true })).rejects.toMatchObject({ code: 'permission-denied' });
        expect(await read(room.id)).toEqual(room);
    });
});
