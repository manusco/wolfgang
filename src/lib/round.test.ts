import { describe, expect, it } from 'vitest';
import { nextLobby, readyUpdate } from './round';
import type { GameState } from '../types';

const game: GameState = {
    id: 'WOLF', hostId: 'a', mode: 'CLASSIC', status: 'NIGHT', phaseEndTime: 0,
    players: Object.fromEntries(['a','b','c','d'].map(id => [id, { id, avatar: '🐾', name: id, isAlive: true, role: 'WOLF' }])),
    nightActions: { readySince: 100, ready: {}, wolfVotes: {}, witchHealUsed: false, witchPoisonUsed: false, witchSaved: false, witchPoisoned: null, seerCheck: null },
    winner: null, dayCount: 0, hunterDeath: null, dayVotes: {},
};

describe('table between rounds', () => {
    it('does not spend action time reading roles', () => {
        expect(readyUpdate(game, 'a', 200, false)).toEqual({ 'nightActions.ready.a': true });
        expect(() => readyUpdate(game, 'b', 201, true)).toThrow();
        expect(() => readyUpdate(game, 'outsider', 200, false)).toThrow();
    });
    it('starts on the last acknowledgement or deliberate fallback, never restarts a timer', () => {
        const waiting = { ...game, nightActions: { ...game.nightActions, ready: { a: true, b: true, c: true } } };
        expect(readyUpdate(waiting, 'd', 200, false).phaseEndTime).toBeGreaterThan(200);
        expect(readyUpdate(waiting, 'b', 90100, true).phaseEndTime).toBeGreaterThan(90100);
        expect(() => readyUpdate({ ...game, phaseEndTime: 500 }, 'a', 200, false)).toThrow();
    });
    it('only lets the host reset a finished room and clears secrets', () => {
        const finished = { ...game, status: 'GAMEOVER' as const, winner: 'WEREWOLVES' as const, accusedPlayerId: 'a', dayCount: 4 };
        expect(() => nextLobby(game, 'a')).toThrow();
        expect(() => nextLobby(finished, 'b')).toThrow();
        const lobby = nextLobby(finished, 'a');
        expect(lobby.players.a).toEqual({ ...game.players.a, role: 'VILLAGER' });
        expect(lobby.status).toBe('LOBBY');
        expect(lobby.accusedPlayerId).toBeUndefined();
        expect(lobby.nightActions.readySince).toBeUndefined();
        expect(lobby.winner).toBeNull();
    });
});
