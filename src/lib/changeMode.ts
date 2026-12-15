import { doc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import type { GameMode, GameState } from '../types';

// Check the current document inside the transaction. An already-open selector
// on another device must never change the rules after roles have been dealt.
export async function changeMode(room: GameState, playerId: string, mode: GameMode) {
    const ref = doc(db, 'games', room.id);
    await runTransaction(db, async tx => {
        const current = (await tx.get(ref)).data() as GameState | undefined;
        if (!current || current.status !== 'LOBBY' || current.mode !== room.mode ||
            current.hostId !== playerId || !current.players[playerId]) {
            throw new Error('Lobby changed');
        }
        tx.update(ref, { mode });
    });
}
