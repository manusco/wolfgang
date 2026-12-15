import { doc, runTransaction, type Transaction } from 'firebase/firestore';
import { db } from './firebase';
import { getPhaseTimer } from './gameService';
import { checkWinCondition, isProtectedOpening, resolveDayVotes, resolveNightActions } from './gameLogic';
import type { GameState, PhaseRecord } from '../types';

export type Action = 'vote' | 'hunt' | 'inspect' | 'heal' | 'poison' | 'predict' | 'revenge';

// Each device subscribes to the whole room, including these records.
const PUBLIC_PHASE_LIMIT = 40;
const PRIVATE_CHECK_LIMIT = 20;

// Derive the opening from the shared deadline, even when rejoining mid-day.
export function votingOpensAt(game: GameState) {
    if (game.status !== 'DAY') return 0;
    if (game.nightActions.defense) return game.phaseEndTime - 15000;
    const discussion = game.mode === 'BLITZ_WOLF' ? 5000 : 10000;
    return game.phaseEndTime - getPhaseTimer(game.mode, 'DAY') + discussion;
}

export function everyoneVoted(game: GameState) {
    const finalists = game.nightActions.defense?.finalists;
    return game.status === 'DAY' && Object.values(game.players).every(p =>
        !p.isAlive || finalists?.includes(p.id) || (finalists ? finalists.includes(game.dayVotes[p.id]) : !!game.dayVotes[p.id]));
}

export function actionPatch(game: GameState, id: string, action: Action, targetId: string) {
    const player = game.players[id];
    const target = game.players[targetId];
    const night = game.nightActions;
    const opening = isProtectedOpening(game);
    const selfPick = action === 'heal' || (opening && (action === 'hunt' || action === 'predict'));
    if (!player || !target?.isAlive || (id === targetId && !selfPick)) return null;
    if (game.status === 'HUNTER_REVENGE') {
        return action === 'revenge' && id === game.hunterDeath?.hunterId ? nextPhase(game, targetId) : null;
    }
    if (!player.isAlive) return null;
    if (game.status === 'DAY') {
        if (Date.now() < votingOpensAt(game)) return null;
        const finalists = night.defense?.finalists;
        if (finalists && (finalists.includes(id) || !finalists.includes(targetId))) return null;
        return action === 'vote' && !game.dayVotes[id] ? { [`dayVotes.${id}`]: targetId } : null;
    }
    if (game.status !== 'NIGHT') return null;
    switch (action) {
        case 'hunt':
            if (night.wolfVotes[id] || game.mode === 'ONE_SHOT_SEER') return null;
            if (game.mode !== 'SURVIVAL_SPRINT' && (player.role !== 'WOLF' || (!opening && target.role === 'WOLF'))) return null;
            return { [`nightActions.wolfVotes.${id}`]: targetId };
        case 'inspect': {
            if (player.role !== 'SEER' || night.seerCheck) return null;
            const previous = night.checks?.[id] ?? [];
            return {
                'nightActions.seerCheck': targetId,
                ...(previous.length >= PRIVATE_CHECK_LIMIT && { [`nightActions.checksTrimmed.${id}`]: true }),
                [`nightActions.checks.${id}`]: [...previous.slice(1 - PRIVATE_CHECK_LIMIT), {
                    round: game.dayCount + 1, targetId, wolf: target.role === 'WOLF',
                }],
            };
        }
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
    const { players, status, mode } = game;
    const nightActions = { ...game.nightActions };
    // Older games can already exceed the limit even if their Seer is now out.
    for (const [id, notes] of Object.entries(nightActions.checks ?? {})) {
        if (notes.length <= PRIVATE_CHECK_LIMIT) continue;
        nightActions.checks = { ...nightActions.checks, [id]: notes.slice(-PRIVATE_CHECK_LIMIT) };
        nightActions.checksTrimmed = { ...nightActions.checksTrimmed, [id]: true };
    }
    const phase = status === 'HUNTER_REVENGE' ? game.hunterDeath?.from ?? 'NIGHT' : status;
    if (phase !== 'DAY' && phase !== 'NIGHT') throw new Error('Inactive phase');
    const dayFirst = mode === 'SURVIVAL_SPRINT' || mode === 'THE_ACCUSED';
    const round = game.dayCount + (phase === 'NIGHT' && !dayFirst ? 1 : 0);
    const history = [...(nightActions.history ?? [])];
    let recap: PhaseRecord = { phase, round, eliminated: [], tied: false };
    if (status === 'HUNTER_REVENGE') {
        // A Hunter's reply completes the same public record, not another vote.
        const previous = history.pop() ?? nightActions.recap;
        if (previous) recap = { ...recap, ...previous };
        if (revengeTarget) {
            recap.eliminated = [...recap.eliminated, revengeTarget];
            recap.hunterTargetId = revengeTarget;
        }
    } else if (phase === 'DAY') {
        const defense = nightActions.defense;
        const dayVotes = defense ? Object.fromEntries(Object.entries(game.dayVotes).filter(([id, target]) =>
            !defense.finalists.includes(id) && defense.finalists.includes(target))) : game.dayVotes;
        const { executedPlayerId, tally } = resolveDayVotes({ ...game, dayVotes });
        if (!defense && mode === 'CLASSIC' && !executedPlayerId) {
            const counts = Object.values(tally);
            const top = Math.max(...counts);
            const leaders = Object.keys(tally).filter(id => tally[id] === top).sort();
            // Each counted ballot belongs to a distinct living voter.
            if (leaders.length === 2 && counts.reduce((total, count) => total + count, 0) >= 4) {
                return {
                    status: 'DAY', dayVotes: {}, phaseEndTime: Date.now() + 30000,
                    nightActions: { ...nightActions, defense: { finalists: [leaders[0], leaders[1]], tally } },
                };
            }
        }
        recap.tally = defense?.tally ?? tally;
        if (defense) recap.juryTally = tally;
        recap.tied = !executedPlayerId && Object.keys(tally).length > 0;
        if (executedPlayerId) recap.eliminated.push(executedPlayerId);
    } else if (isProtectedOpening(game)) {
        const wolf = Object.values(players).find(p => p.isAlive && p.role === 'WOLF');
        const pick = wolf && nightActions.wolfVotes[wolf.id];
        recap.speakerId = pick && players[pick]?.isAlive ? pick : null;
    } else {
        recap.eliminated = resolveNightActions(game).deadPlayerIds;
    }
    history.push(recap);
    if (history.length > PUBLIC_PHASE_LIMIT) {
        // The results screen revisits the wolf's choice of first speaker.
        history.splice(history[0].speakerId ? 1 : 0, history.length - PUBLIC_PHASE_LIMIT);
        nightActions.historyTrimmed = true;
    }
    const { eliminated } = recap;
    const survivors = { ...players };
    for (const id of eliminated) survivors[id] = { ...players[id], isAlive: false };
    const hunterId = eliminated.find(id => players[id].role === 'HUNTER');
    if (hunterId && status !== 'HUNTER_REVENGE' && Object.values(survivors).some(p => p.isAlive)) {
        return { status: 'HUNTER_REVENGE', hunterDeath: { hunterId, from: phase, targetId: null },
            phaseEndTime: Date.now() + 20000, players: survivors, dayVotes: {},
            nightActions: { ...nightActions, defense: null, recap, history } };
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
            ...nightActions, defense: null, recap, history, wolfVotes: {}, witchSaved: false, witchPoisoned: null,
            predictions: phase === 'NIGHT' ? nightActions.predictions ?? {} : {},
            seerCheck: mode === 'ONE_SHOT_SEER' ? nightActions.seerCheck : null,
        },
    };
}

export async function play(game: GameState, id: string, action?: Action, targetId?: string) {
    const ref = doc(db, 'games', game.id);
    const commit = async (tx: Transaction) => {
        const current = (await tx.get(ref)).data() as GameState | undefined;
        if (!current?.players[id] || current.status !== game.status ||
            !!current.nightActions.defense !== !!game.nightActions.defense ||
            current.nightActions.readySince !== game.nightActions.readySince ||
            current.phaseEndTime !== game.phaseEndTime || current.phaseEndTime <= 0) {
            if (action) throw new Error('Phase changed');
            return;
        }
        if (!action) {
            if (Date.now() < votingOpensAt(current)) return;
            if ((current.hostId !== id || current.nightActions.defense) &&
                Date.now() < current.phaseEndTime && !everyoneVoted(current)) return;
            tx.update(ref, nextPhase(current));
            return;
        }
        if (Date.now() >= current.phaseEndTime || !targetId) throw new Error('Voting closed');
        const patch = actionPatch(current, id, action, targetId);
        if (!patch) throw new Error('Invalid or duplicate action');
        tx.update(ref, patch);
    };

    if (!action) return runTransaction(db, commit);
    // A concurrent ballot can invalidate the room revision. Keep both the
    // transaction and the deadline check on every attempt. Spread the first
    // retry across seats before falling back to the SDK's normal backoff.
    try {
        await runTransaction(db, commit, { maxAttempts: 1 });
    } catch (error) {
        const code = (error as { code?: string })?.code;
        if (code === 'failed-precondition' || code === 'aborted') {
            const seats = Object.keys(game.players).sort();
            const slot = seats.indexOf(id);
            const delay = 40 + slot * 80 + Math.random() * 35;
            const remaining = game.phaseEndTime - Date.now();
            if (remaining <= 0) throw new Error('Voting closed');
            await new Promise(resolve => setTimeout(resolve, Math.min(delay, remaining / 4)));
        } else if (code !== 'unavailable' && code !== 'deadline-exceeded') {
            throw error;
        }
        if (Date.now() >= game.phaseEndTime) throw new Error('Voting closed');
        await runTransaction(db, commit);
    }
}
