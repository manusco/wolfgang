import { deleteField, doc, runTransaction, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { AVATARS } from './avatars';
import { db } from './firebase';
import { GameState, Role, GameMode, GameStatus } from '../types';

/**
 * Generates a random 4-letter room code
 */
export function generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Exclude I, O to avoid confusion
    let code = '';
    for (let i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

/**
 * Shuffle an array (Fisher-Yates algorithm)
 */
function shuffle<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

/**
 * Assign roles to players
 */
function assignRoles(playerIds: string[], roleConfig: { wolves: number; seer: number; witch: number }): Record<string, Role> {
    const roles: Role[] = [];

    // Add werewolves
    for (let i = 0; i < roleConfig.wolves; i++) {
        roles.push('WOLF');
    }

    // Add seer
    if (roleConfig.seer > 0) roles.push('SEER');

    // Add witch
    if (roleConfig.witch > 0) roles.push('WITCH');

    if (roleConfig.witch && playerIds.length >= 8) roles.push('HUNTER');

    // Fill remaining with villagers
    while (roles.length < playerIds.length) {
        roles.push('VILLAGER');
    }

    // Shuffle and assign
    const shuffledRoles = shuffle(roles);
    const assignment: Record<string, Role> = {};

    playerIds.forEach((playerId, index) => {
        assignment[playerId] = shuffledRoles[index];
    });

    return assignment;
}

/**
 * Create a new game
 */
export async function createGame(hostId: string, hostName: string, hostAvatar: string, mode: GameMode = 'CLASSIC'): Promise<string> {
    const initialGame: GameState = {
        id: '',
        hostId,
        status: 'LOBBY',
        mode,
        phaseEndTime: 0,
        players: {
            [hostId]: {
                id: hostId,
                name: hostName,
                role: 'VILLAGER', // Will be assigned when game starts
                isAlive: true,
                avatar: hostAvatar,
            },
        },
        nightActions: {
            wolfVotes: {},
            witchHealUsed: false,
            witchPoisonUsed: false,
            witchSaved: false,
            witchPoisoned: null,
            seerCheck: null,
        },
        dayVotes: {},
        hunterDeath: null,
        winner: null,
        dayCount: 0,
    };

    return runTransaction(db, async tx => {
        for (let attempt = 0; attempt < 6; attempt++) {
            const id = generateRoomCode();
            const ref = doc(db, 'games', id);
            if ((await tx.get(ref)).exists()) continue;
            tx.set(ref, { ...initialGame, id });
            return id;
        }
        throw new Error('No free room code');
    });
}

/**
 * Join an existing game
 */
export async function joinGame(
    roomCode: string,
    playerId: string,
    playerName: string,
    playerAvatar: string
): Promise<boolean> {
    const gameRef = doc(db, 'games', roomCode);
    return runTransaction(db, async tx => {
        const snap = await tx.get(gameRef);
        if (!snap.exists()) throw new Error('Game not found');
        const game = snap.data() as GameState;
        if (game.players[playerId]) return true;
        if (game.status !== 'LOBBY') throw new Error('Game already started');
        const players = Object.values(game.players);
        if (players.length >= 20) throw new Error('Room full');
        if (players.some(p => p.name.trim().toLowerCase() === playerName.trim().toLowerCase())) {
            throw new Error('Name taken');
        }
        tx.update(gameRef, {
            [`players.${playerId}`]: {
                id: playerId, name: playerName, role: 'VILLAGER', isAlive: true,
                avatar: playerAvatar || AVATARS.find(icon => !players.some(p => p.avatar === icon)) || AVATARS[0],
            },
        });
        return true;
    });
}

// Compare the roster seen by the host on every transaction retry. A swapped
// seat can leave the count unchanged, and Firestore may reorder map keys.
function checkReviewedLobby(shown: GameState, current: GameState) {
    const seats = Object.entries(shown.players);
    if (shown.status !== 'LOBBY' || shown.hostId !== current.hostId || shown.mode !== current.mode ||
        seats.length !== Object.keys(current.players).length || seats.some(([id, seat]) => {
            const actual = current.players[id];
            return !actual || actual.id !== seat.id || actual.name !== seat.name || actual.avatar !== seat.avatar;
        })) throw new Error('Lobby changed');
}

export async function startGame(shown: GameState, hostId: string): Promise<void> {
    const gameRef = doc(db, 'games', shown.id);
    await runTransaction(db, async tx => {
        const gameSnap = await tx.get(gameRef);

        if (!gameSnap.exists()) throw new Error('Game not found');

        const game = gameSnap.data() as GameState;
        if (game.hostId !== hostId || !game.players[hostId]) throw new Error('Host only');
        if (game.status !== 'LOBBY') throw new Error('Game already started');
        checkReviewedLobby(shown, game);
        const playerIds = Object.keys(game.players);

        // Minimum of 4 players: two- and three-player Werewolf is degenerate
        // (role config drops a special role and win math collapses to a coin flip).
        if (playerIds.length < 4) {
            throw new Error('Not enough players. Need at least 4 players.');
        }

        // Default role configuration
        let roleConfig = {
            wolves: Math.max(1, Math.floor(playerIds.length / 4)),
            seer: 1,
            witch: playerIds.length >= 6 ? 1 : 0,
        };

        // Mode-specific role configuration
        if (game.mode === 'BLITZ_WOLF') {
            roleConfig = { wolves: 1, seer: 0, witch: 0 };
        } else if (game.mode === 'ONE_SHOT_SEER') {
            roleConfig = { wolves: 1, seer: 1, witch: 0 };
        } else if (game.mode === 'THE_ACCUSED') {
            roleConfig = { wolves: 1, seer: 0, witch: 0 };
        } else if (game.mode === 'SURVIVAL_SPRINT') {
            roleConfig = { wolves: 1, seer: 0, witch: 0 };
        }

        const roleAssignments = assignRoles(playerIds, roleConfig);

        const initialPhase = game.mode === 'SURVIVAL_SPRINT' || game.mode === 'THE_ACCUSED' ? 'DAY' : 'NIGHT';

        // Update all players with their roles
        const updates: Record<string, unknown> = {
            status: initialPhase,
            phaseEndTime: 0,
            'nightActions.ready': {},
            'nightActions.readySince': Date.now(),
            'nightActions.protectedOpening': game.mode === 'CLASSIC' && playerIds.length === 4,
            dayCount: initialPhase === 'DAY' ? 1 : 0,
        };

        playerIds.forEach((playerId) => {
            updates[`players.${playerId}.role`] = roleAssignments[playerId];
        });

        if (game.mode === 'THE_ACCUSED') {
            updates.accusedPlayerId = playerIds[Math.floor(Math.random() * playerIds.length)];
        }

        tx.update(gameRef, updates);
    });
}

/**
 * Get phase timer based on game mode
 */
export function getPhaseTimer(mode: GameMode, phase: GameStatus): number {
    if (mode === 'BLITZ_WOLF') {
        // Blitz Wolf: Ultra-fast timers (Strict 15s/30s)
        if (phase === 'NIGHT') return 15000; // 15s
        if (phase === 'DAY') return 30000; // 30s
        return 15000; // 15s voting (if separate, but usually part of Day)
    }

    if (mode === 'ONE_SHOT_SEER') {
        // One Shot Seer: Fast night (no kills), longer day for deduction
        if (phase === 'NIGHT') return 15000; // 15s (just for Seer)
        if (phase === 'DAY') return 60000; // 60s discussion
        return 30000;
    }

    if (mode === 'THE_ACCUSED') {
        // The Accused: Standard timers
        if (phase === 'NIGHT') return 25000; // 25s
        if (phase === 'DAY') return 75000; // 75s
        return 30000;
    }

    if (mode === 'SURVIVAL_SPRINT') {
        // Survival Sprint: Fast paced
        if (phase === 'NIGHT') return 30000; // 30s
        if (phase === 'DAY') return 45000; // 45s
        return 20000;
    }

    // Classic mode: Standard timers
    if (phase === 'NIGHT') return 30000; // 30s
    if (phase === 'DAY') return 90000; // 90s
    return 30000;
}

/**
 * Subscribe to game updates
 */
export function subscribeToGame(
    roomCode: string,
    callback: (game: GameState) => void,
    onIssue: (issue: 'offline' | 'missing' | 'error') => void
): Unsubscribe {
    const gameRef = doc(db, 'games', roomCode);
    return onSnapshot(gameRef, { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.fromCache) return onIssue('offline');
        if (!snapshot.exists()) return onIssue('missing');
        callback(snapshot.data() as GameState);
    }, () => onIssue('error'));
}

export async function removeLobbyPlayer(shown: GameState, hostId: string, playerId: string) {
    const ref = doc(db, 'games', shown.id);
    await runTransaction(db, async tx => {
        const snapshot = await tx.get(ref);
        const room = snapshot.data() as GameState | undefined;
        if (!room || room.status !== 'LOBBY' || hostId !== room.hostId || !room.players[hostId] || hostId === playerId) {
            throw new Error('Cannot remove player');
        }
        checkReviewedLobby(shown, room);
        if (!room.players[playerId]) throw new Error('Lobby changed');
        tx.update(ref, { [`players.${playerId}`]: deleteField() });
    });
}
