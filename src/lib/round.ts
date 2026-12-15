import { doc, runTransaction } from 'firebase/firestore';
import type { GameState } from '../types';
import { db } from './firebase';
import { getPhaseTimer } from './gameService';

export function readyUpdate(game: GameState, id: string, now: number, force: boolean) {
    const { ready = {}, readySince } = game.nightActions;
    if (!game.players[id] || game.phaseEndTime !== 0 || !readySince ||
        (game.status !== 'NIGHT' && game.status !== 'DAY')) throw Error('Round changed');
    if (force && (!ready[id] || now < readySince + 90000)) throw Error('Still reading');
    const start = force || Object.keys(game.players).every(key => key === id || ready[key]);
    return {
        ['nightActions.ready.' + id]: true,
        ...(start ? { phaseEndTime: now + getPhaseTimer(game.mode, game.status) } : {}),
    };
}

export function nextLobby(game: GameState, id: string): GameState {
    if (game.hostId !== id || game.status !== 'GAMEOVER') throw Error('Cannot reopen room');
    return {
        id: game.id, hostId: id, mode: game.mode, status: 'LOBBY',
        phaseEndTime: 0, dayCount: 0, winner: null, dayVotes: {}, hunterDeath: null,
        players: Object.fromEntries(Object.values(game.players).map(player => [
            player.id, { ...player, role: 'VILLAGER', isAlive: true },
        ])),
        nightActions: {
            wolfVotes: {}, witchHealUsed: false, witchPoisonUsed: false,
            witchSaved: false, witchPoisoned: null, seerCheck: null,
        },
    };
}

export function replayInterest(game: GameState, id: string, interested: boolean) {
    if (game.status !== 'GAMEOVER' || !game.players[id] || game.hostId === id)
        throw Error('Not a guest at results');
    return { ['nightActions.rematch.' + id]: interested };
}

export function changeRound(room: GameState, id: string, action: 'ready' | 'start' | 'rematch' | 'joinNext' | 'undoNext') {
    const ref = doc(db, 'games', room.id);
    return runTransaction(db, async tx => {
        const game = (await tx.get(ref)).data() as GameState;
        if (game.status !== room.status || game.nightActions.readySince !== room.nightActions.readySince)
            throw Error('Round changed');
        if (action === 'rematch') tx.set(ref, nextLobby(game, id));
        else if (action === 'joinNext' || action === 'undoNext')
            tx.update(ref, replayInterest(game, id, action === 'joinNext'));
        else tx.update(ref, readyUpdate(game, id, Date.now(), action === 'start'));
    });
}
