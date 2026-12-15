import { GameState, Player } from '../types';

// A deal opts in explicitly so upgrading during an older game cannot change a kill to a nomination.
export function isProtectedOpening(game: GameState) {
    return game.mode === 'CLASSIC' && game.status === 'NIGHT' && game.dayCount === 0 &&
        game.nightActions.protectedOpening === true;
}

/**
 * Resolve night actions and determine who dies
 */
export function resolveNightActions(game: GameState): { deadPlayerIds: string[]; hunterDied: boolean } {
    if (isProtectedOpening(game)) return { deadPlayerIds: [], hunterDied: false };
    const deadPlayerIds: string[] = [];
    let hunterDied = false;

    // 1. Determine wolf victim (most voted)
    const wolfVotes = game.nightActions.wolfVotes;
    let victim: string | null = null;

    // BLITZ_WOLF: If no votes, random kill
    if (game.mode === 'BLITZ_WOLF' && Object.keys(wolfVotes).length === 0) {
        const villagers = Object.values(game.players).filter(p => p.role !== 'WOLF' && p.isAlive);
        if (villagers.length > 0) {
            victim = villagers[Math.floor(Math.random() * villagers.length)].id;
        }
    } else if (Object.keys(wolfVotes).length > 0) {
        // Only count votes from ALIVE werewolves
        const relevantVotes: Record<string, string> = {};
        Object.entries(wolfVotes).forEach(([voterId, targetId]) => {
            const voter = game.players[voterId];
            if (voter && voter.isAlive && voter.role === 'WOLF') {
                relevantVotes[voterId] = targetId;
            }
        });

        const voteCounts: Record<string, number> = {};
        Object.values(relevantVotes).forEach(targetId => {
            voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
        });

        // Find player with most votes
        let maxVotes = 0;
        let potentialVictims: string[] = [];

        Object.entries(voteCounts).forEach(([playerId, count]) => {
            if (count > maxVotes) {
                maxVotes = count;
                potentialVictims = [playerId];
            } else if (count === maxVotes) {
                potentialVictims.push(playerId);
            }
        });

        // Tie-breaking: If there's a tie, NO ONE dies from wolves (Standard)
        if (potentialVictims.length === 1) {
            const potentialVictimId = potentialVictims[0];
            // Only allow killing players that actually exist in the game
            if (game.players[potentialVictimId]) {
                victim = potentialVictimId;
            }
        }
    }

    // ONE_SHOT_SEER: No night kills from wolves
    if (game.mode === 'ONE_SHOT_SEER') {
        victim = null;
    }

    // 2. Apply Witch Logic
    // If witch saved the victim, they don't die
    if (victim && !game.nightActions.witchSaved) {
        deadPlayerIds.push(victim);
    }

    // If witch poisoned someone, they die
    if (game.nightActions.witchPoisoned) {
        const poisonTargetId = game.nightActions.witchPoisoned;
        // Verify target exists and is not already dead for another reason
        if (game.players[poisonTargetId] && !deadPlayerIds.includes(poisonTargetId)) {
            deadPlayerIds.push(poisonTargetId);
        }
    }

    // 3. Check for Hunter Death
    deadPlayerIds.forEach(id => {
        const player = game.players[id];
        if (player && player.role === 'HUNTER') {
            hunterDied = true;
        }
    });

    return { deadPlayerIds, hunterDied };
}

/**
 * Resolve day votes and determine who gets executed
 */
export function resolveDayVotes(game: GameState) {
    const dayVotes = game.dayVotes;
    let hunterDied = false;

    // Count votes from ALIVE players
    const voteCounts: Record<string, number> = {};
    Object.entries(dayVotes).forEach(([voterId, targetId]) => {
        const voter = game.players[voterId];
        const target = game.players[targetId];
        if (voter?.isAlive && target?.isAlive && voterId !== targetId) {
            voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
        }
    });

    // Find player with most votes
    let maxVotes = 0;
    let potentialVictims: string[] = [];

    Object.entries(voteCounts).forEach(([playerId, count]) => {
        if (count > maxVotes) {
            maxVotes = count;
            potentialVictims = [playerId];
        } else if (count === maxVotes) {
            potentialVictims.push(playerId);
        }
    });

    // Tie-breaking: If there's a tie, NO ONE gets executed
    let executed: string | null = null;
    if (potentialVictims.length === 1) {
        executed = potentialVictims[0];
    }

    if (executed && game.players[executed] && game.players[executed].role === 'HUNTER') {
        hunterDied = true;
    }

    return { executedPlayerId: executed, hunterDied, tally: voteCounts };
}

/**
 * Check if game is over and determine winner
 * For SURVIVAL_SPRINT mode: Wolf wins if alive at Final 2, villagers win if wolf is eliminated
 */
export function checkWinCondition(
    players: Record<string, Player>,
    mode?: string,
    dayCount: number = 0
): 'VILLAGERS' | 'WEREWOLVES' | null {
    const alivePlayers = Object.values(players).filter(p => p.isAlive);
    const aliveWolves = alivePlayers.filter(p => p.role === 'WOLF');
    const aliveVillagers = alivePlayers.filter(p => p.role !== 'WOLF');

    // Edge case: Everyone dead (Mutual destruction) -> Draw? Or Wolves win? 
    // Usually, if wolves die last, Villagers win. But if simultaneous... 
    // Let's say if NO wolves are alive, Villagers win (even if 0 villagers).
    if (aliveWolves.length === 0) {
        return 'VILLAGERS';
    }

    // SURVIVAL_SPRINT mode: Wolf wins if alive at Final 2
    if (mode === 'SURVIVAL_SPRINT') {
        if (alivePlayers.length <= 2 && aliveWolves.length > 0) {
            return 'WEREWOLVES';
        }
        return null;
    }

    // At one against one the only possible full ballot is a tie.
    if (mode === 'ONE_SHOT_SEER') {
        if (dayCount >= 3 || alivePlayers.length <= 2) {
            return 'WEREWOLVES';
        }
        // Villagers win if they kill the wolf (handled by aliveWolves.length === 0 check above)
        return null;
    }

    // Standard mode: Werewolves win if they equal or outnumber villagers
    if (aliveWolves.length >= aliveVillagers.length) {
        return 'WEREWOLVES';
    }

    return null;
}
