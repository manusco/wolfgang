import { doc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { getPhaseTimer } from './gameService';
import { checkWinCondition, resolveDayVotes, resolveNightActions } from './gameLogic';
import type { GameState } from '../types';

export type Action = 'vote' | 'hunt' | 'inspect' | 'heal' | 'poison' | 'predict' | 'revenge';

// Derive the opening from the shared deadline, even when rejoining mid-day.
export function votingOpensAt(game: GameState) {
    if (game.status !== 'DAY') return 0;
    const discussion = game.mode === 'BLITZ_WOLF' ? 5000 : 10000;
    return game.phaseEndTime - getPhaseTimer(game.mode, 'DAY') + discussion;
}

export function actionPatch(game: GameState, id: string, action: Action, targetId: string) {
    const player = game.players[id];
    const target = game.players[targetId];
    const night = game.nightActions;
    if (!player || !target?.isAlive || (id === targetId && action !== 'heal')) return null;
    if (game.status === 'HUNTER_REVENGE') {
        return action === 'revenge' && id === game.hunterDeath?.hunterId ? nextPhase(game, targetId) : null;
    }
    if (!player.isAlive) return null;
    if (game.status === 'DAY') {
        if (Date.now() < votingOpensAt(game)) return null;
        return action === 'vote' && !game.dayVotes[id] ? { [`dayVotes.${id}`]: targetId } : null;
    }
    if (game.status !== 'NIGHT') return null;
    switch (action) {
        case 'hunt':
            if (night.wolfVotes[id] || game.mode === 'ONE_SHOT_SEER') return null;
            if (game.mode !== 'SURVIVAL_SPRINT' && (player.role !== 'WOLF' || target.role === 'WOLF')) return null;
            return { [`nightActions.wolfVotes.${id}`]: targetId };
        case 'inspect':
            return player.role === 'SEER' && !night.seerCheck ? { 'nightActions.seerCheck': targetId } : null;
        case 'predict':
            return !night.predictions?.[id] ? { [`nightActions.predictions.${id}`]: targetId } : null;
        case 'heal':
        case 'poison':
            if (player.role !== 'WITCH' || night.witchSaved || night.witchPoisoned) return null;
            if (action === 'heal') {
                return !night.witchHealUsed ? { 'nightActions.witchHealUsed': true, 'nightActions.witchSaved': true } : null;
            }
            return !night.witchPoisonUsed ? { 'nightActions.witchPoisonUsed': true, 'nightActions.witchPoisoned': targetId } : null;
        default: return null;
    }
}

// One commit covers the outcome, next deadline and clearing the previous ballot.
export function nextPhase(game: GameState, revengeTarget?: string): Partial<GameState> {
    const { players, status, mode, nightActions } = game;
    const phase = status === 'HUNTER_REVENGE' ? game.hunterDeath?.from ?? 'NIGHT' : status;
    if (phase !== 'DAY' && phase !== 'NIGHT') throw new Error('Inactive phase');
    const eliminated: string[] = [];
    if (status === 'HUNTER_REVENGE') {
        eliminated.push(...(nightActions.recap?.eliminated ?? []));
        if (revengeTarget) eliminated.push(revengeTarget);
    } else if (phase === 'DAY') {
        const { executedPlayerId } = resolveDayVotes(game);
        if (executedPlayerId) eliminated.push(executedPlayerId);
    } else {
        eliminated.push(...resolveNightActions(game).deadPlayerIds);
    }
    const survivors = { ...players };
    for (const id of eliminated) survivors[id] = { ...players[id], isAlive: false };
    const recap = { phase, eliminated, tied: phase === 'DAY' && !eliminated.length && Object.keys(game.dayVotes).length > 0 } as const;
    const hunterId = eliminated.find(id => players[id].role === 'HUNTER');
    if (hunterId && status !== 'HUNTER_REVENGE' && Object.values(survivors).some(p => p.isAlive)) {
        return { status: 'HUNTER_REVENGE', hunterDeath: { hunterId, from: phase, targetId: null },
            phaseEndTime: Date.now() + 20000, players: survivors, nightActions: { ...nightActions, recap } };
    }

    const winner = checkWinCondition(survivors, mode, game.dayCount);
    const skipNight = mode === 'ONE_SHOT_SEER' && (nightActions.seerCheck ||
        !Object.values(survivors).some(p => p.role === 'SEER' && p.isAlive));
    const next = phase === 'NIGHT' || skipNight ? 'DAY' : 'NIGHT';
    return {
        players: survivors, winner, hunterDeath: null, dayVotes: {},
        status: winner ? 'GAMEOVER' : next,
        phaseEndTime: winner ? 0 : Date.now() + getPhaseTimer(mode, next),
        dayCount: game.dayCount + (!winner && next === 'DAY' ? 1 : 0),
        nightActions: {
            ...nightActions, recap, wolfVotes: {}, witchSaved: false, witchPoisoned: null,
            predictions: phase === 'NIGHT' ? nightActions.predictions ?? {} : {},
            seerCheck: mode === 'ONE_SHOT_SEER' ? nightActions.seerCheck : null,
        },
    };
}

export async function play(game: GameState, id: string, action?: Action, targetId?: string) {
    const ref = doc(db, 'games', game.id);
    await runTransaction(db, async tx => {
        const current = (await tx.get(ref)).data() as GameState | undefined;
        if (!current?.players[id] || current.status !== game.status ||
            current.phaseEndTime !== game.phaseEndTime || current.phaseEndTime <= 0) {
            if (action) throw new Error('Phase changed');
            return;
        }
        if (!action) {
            if (Date.now() < votingOpensAt(current)) return;
            if (current.hostId !== id && Date.now() < current.phaseEndTime) return;
            tx.update(ref, nextPhase(current));
            return;
        }
        if (Date.now() >= current.phaseEndTime || !targetId) throw new Error('Voting closed');
        const patch = actionPatch(current, id, action, targetId);
        if (!patch) throw new Error('Invalid or duplicate action');
        tx.update(ref, patch);
    });
}
