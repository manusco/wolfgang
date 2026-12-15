import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useGameStore } from '../../store/gameStore';
import { useLanguageStore } from '../../store/languageStore';
import { GameState, Role } from '../../types';
import { NightPhase } from './NightPhase';
import { DayPhase } from './DayPhase';
import { HostControls } from './HostControls';
import { RoleReveal } from './RoleReveal';
import { actionPatch, everyoneVoted, nextPhase, play, votingOpensAt } from '../../lib/phaseService';
import { runTransaction } from 'firebase/firestore';

vi.mock('../../lib/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), runTransaction: vi.fn() }));

function room(role: Role): GameState {
    return {
        id: 'TEST', hostId: 'b', status: 'NIGHT', mode: 'CLASSIC', phaseEndTime: Date.now() + 30000,
        players: Object.fromEntries(['a','b','c','d'].map(id => [id, {
            id, name: id.toUpperCase(), avatar: '🌙', isAlive: true, role: id === 'a' ? role : id === 'b' ? 'WOLF' : 'VILLAGER',
        }])),
        nightActions: { wolfVotes: {}, witchHealUsed: false, witchPoisonUsed: false,
            witchSaved: false, witchPoisoned: null, seerCheck: null },
        dayVotes: {}, hunterDeath: null, winner: null, dayCount: 0,
    };
}

beforeEach(() => {
    useLanguageStore.setState({ language: 'en' });
    useGameStore.setState({ playerId: 'a', game: room('SEER') });
});

describe('private gameplay', () => {
    it('confirms a wolf self-nomination as a speaker choice, never as a heal', () => {
        const game = room('VILLAGER');
        game.nightActions.protectedOpening = true;
        useGameStore.setState({ game, playerId: 'b' });
        render(<NightPhase />);
        fireEvent.click(screen.getByRole('button', { name: 'B' }));
        expect(screen.getByRole('button', { name: 'Choose B' })).toBeVisible();
    });

    it('keeps the check result off the ballot and restores it behind the private role card', () => {
        const game = room('SEER');
        game.nightActions.seerCheck = 'b';
        game.nightActions.checks = { a: [{ targetId: 'b', round: 1, wolf: true }] };
        useGameStore.setState({ game });
        render(<><NightPhase /><RoleReveal role="SEER" avatar="" onContinue={vi.fn()} /></>);
        expect(screen.getByRole('status')).toHaveTextContent('Check saved.');
        expect(screen.queryByText('My checks')).toBeNull();
        expect(screen.queryByText(/werewolf/i)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /reveal/i }));
        expect(screen.getByText('My checks')).toBeVisible();
        expect(screen.getByText(/werewolf/i)).toBeVisible();
    });

    it.each([
        ['CLASSIC', 90000, 10000, 'A'],
        ['THE_ACCUSED', 75000, 10000, 'D'],
        ['BLITZ_WOLF', 30000, 5000, 'A'],
    ] as const)('opens voting automatically after a shared discussion in %s, even on reload', (mode, duration, delay, speaker) => {
        vi.useFakeTimers();
        try {
            const game = room('VILLAGER');
            game.status = 'DAY';
            game.mode = mode;
            game.dayCount = 1;
            game.phaseEndTime = Date.now() + duration;
            if (mode === 'THE_ACCUSED') game.accusedPlayerId = 'd';
            useGameStore.setState({ game, playerId: game.hostId });
            const first = render(<><DayPhase /><HostControls /></>);
            expect(screen.getByText(/speaks first/)).toHaveTextContent(speaker + ' speaks first');
            expect(screen.queryAllByRole('button')).toHaveLength(0);
            act(() => vi.advanceTimersByTime(2000));
            first.unmount();
            render(<><DayPhase /><HostControls /></>);
            act(() => vi.advanceTimersByTime(delay - 2001));
            expect(screen.queryAllByRole('button')).toHaveLength(0);
            act(() => vi.advanceTimersByTime(1));
            expect(screen.getByRole('button', { name: 'A' })).toBeVisible();
            fireEvent.click(screen.getByText('Host options'));
            expect(screen.getByRole('button', { name: 'Close voting' })).toBeVisible();
        } finally {
            vi.useRealTimers();
        }
    });
    it('never shows the private card before a deliberate reveal', () => {
        render(<RoleReveal role="WOLF" avatar="" onContinue={vi.fn()} />);
        expect(screen.queryByText(/werewolf/i)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /reveal/i }));
        expect(screen.getAllByText(/werewolf/i).length).toBeGreaterThan(0);
    });

    it('keeps eliminated wolves out of the night vote', () => {
        const game = room('WOLF');
        game.players.a.isAlive = false;
        useGameStore.setState({ game });
        render(<NightPhase />);
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    it('restores a day vote after rejoining', () => {
        useGameStore.setState({ game: { ...room('VILLAGER'), status: 'DAY', dayVotes: { a: 'b' } } });
        render(<DayPhase />);
        expect(screen.getByRole('status')).toHaveTextContent('B');
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    it('requires explicit confirmation before spending the seer check', () => {
        render(<NightPhase />);
        fireEvent.click(screen.getByRole('button', { name: 'B' }));
        expect(screen.getByRole('button', { name: /inspect B/i })).toBeEnabled();
    });
});

describe('phase outcomes', () => {
    it('lets the wolf name themselves as speaker, with every seat still alive at dawn', () => {
        const game = room('VILLAGER');
        game.nightActions.protectedOpening = true;
        expect(actionPatch(game, 'b', 'hunt', 'b')).toEqual({ 'nightActions.wolfVotes.b': 'b' });
        expect(actionPatch(game, 'a', 'predict', 'a')).toBeTruthy();
        game.nightActions.wolfVotes.b = 'b';
        const day = { ...game, ...nextPhase(game) };
        expect(day.status).toBe('DAY');
        expect(Object.values(day.players).every(p => p.isAlive)).toBe(true);
        expect(day.nightActions.history).toEqual([{ phase: 'NIGHT', round: 1, eliminated: [], tied: false, speakerId: 'b' }]);
        useGameStore.setState({ game: day });
        render(<DayPhase />);
        expect(screen.getByText(/speaks first/)).toHaveTextContent('B speaks first');
        const night = { ...day, ...nextPhase(day) };
        expect(actionPatch(night, 'b', 'hunt', 'b')).toBeNull();
        night.nightActions.wolfVotes.b = 'c';
        expect(nextPhase(night).players?.c.isAlive).toBe(false);
    });

    it('distinguishes a timeout from a wolf choice and preserves in-flight older rooms', () => {
        const game = room('VILLAGER');
        game.nightActions.protectedOpening = true;
        expect(nextPhase(game).nightActions?.history?.[0].speakerId).toBeNull();
        delete game.nightActions.protectedOpening;
        game.nightActions.wolfVotes.b = 'c';
        expect(nextPhase(game).players?.c.isAlive).toBe(false);
    });

    it('stores clues by Seer and publishes only a closed day tally', () => {
        const game = room('SEER');
        const checks = [{ targetId: 'b', round: 1, wolf: true }];
        expect(actionPatch(game, 'a', 'inspect', 'b')).toMatchObject({ 'nightActions.checks.a': checks });
        game.nightActions.checks = { a: checks };
        game.nightActions.seerCheck = 'b';
        const day = { ...game, ...nextPhase(game) };
        day.dayVotes = { a: 'b', b: 'a', c: 'd', d: 'c' };
        const night = { ...day, ...nextPhase(day) };
        expect(night.nightActions.checks).toEqual({ a: checks });
        expect(night.nightActions.history).toEqual([
            { phase: 'NIGHT', round: 1, eliminated: [], tied: false },
            { phase: 'DAY', round: 1, eliminated: [], tied: true, tally: { a: 1, b: 1, c: 1, d: 1 } },
        ]);
        expect(actionPatch(night, 'a', 'inspect', 'd')).toMatchObject({ 'nightActions.checks.a': [...checks, { targetId: 'd', round: 2, wolf: false }] });
    });

    it('guards discussion against both an early ballot and an early host transition', async () => {
        const game = room('VILLAGER');
        game.status = 'DAY';
        game.phaseEndTime = Date.now() + 90000;
        const tx = { get: async () => ({ data: () => game }), update: vi.fn() };
        vi.mocked(runTransaction).mockImplementation((_db, execute) => execute(tx as unknown as Parameters<typeof execute>[0]));
        await play(game, game.hostId);
        await expect(play(game, 'a', 'vote', 'b')).rejects.toThrow();
        expect(tx.update).not.toHaveBeenCalled();
        game.phaseEndTime -= 10000;
        await play(game, 'a', 'vote', 'b');
        expect(tx.update).toHaveBeenCalledTimes(1);
    });
    it('lets a returning non-host resolve an expired phase once, ignoring stale devices', async () => {
        const game = room('VILLAGER');
        let current = game;
        const update = vi.fn((_ref: unknown, patch: Partial<GameState>) => {
            current = { ...current, ...patch };
        });
        const tx = { get: async () => ({ data: () => current }), update };
        vi.mocked(runTransaction).mockImplementation((_db, execute) => execute(tx as unknown as Parameters<typeof execute>[0]));
        await play(game, 'a');
        expect(update).not.toHaveBeenCalled();
        game.phaseEndTime = Date.now() - 5000;
        await play(game, 'a');
        await play(game, 'b');
        expect(update).toHaveBeenCalledTimes(1);
        expect(current.status).toBe('DAY');
        await expect(play(game, 'b', 'hunt', 'c')).rejects.toThrow('Phase changed');
    });
    it('ends a third tied vote in One Shot Seer and never grants another check', () => {
        const game = room('SEER');
        game.mode = 'ONE_SHOT_SEER';
        game.nightActions.seerCheck = 'b';
        expect(actionPatch(game, 'a', 'inspect', 'c')).toBeNull();
        const day = { ...game, ...nextPhase(game) };
        expect(day.dayCount).toBe(1);
        expect(nextPhase(day)).toMatchObject({ status: 'DAY', dayCount: 2 });
        expect(nextPhase({ ...day, dayCount: 3, dayVotes: { a: 'b', b: 'a' } }))
            .toMatchObject({ status: 'GAMEOVER', winner: 'WEREWOLVES' });
    });

    it('protects the village for one night and consumes the potion', () => {
        const game = room('WITCH');
        expect(actionPatch(game, 'a', 'heal', 'a')).toMatchObject({ 'nightActions.witchHealUsed': true });
        Object.assign(game.nightActions, { witchSaved: true, witchHealUsed: true, wolfVotes: { b: 'c' } });
        expect(actionPatch(game, 'a', 'poison', 'b')).toBeNull();
        const day = { ...game, ...nextPhase(game) };
        expect(day.players.c.isAlive).toBe(true);
        const night = { ...day, ...nextPhase(day) };
        expect(actionPatch(night, 'a', 'heal', 'a')).toBeNull();
        expect(actionPatch(night, 'a', 'poison', 'b')).toBeTruthy();
    });

    it('checks hunter choice before declaring a winner and resumes the correct phase', () => {
        const game = room('HUNTER');
        game.status = 'DAY';
        game.dayVotes = { b: 'a' };
        const revenge = { ...game, ...nextPhase(game) };
        expect(revenge.status).toBe('HUNTER_REVENGE');
        expect(nextPhase(revenge).status).toBe('NIGHT');
        expect(nextPhase(revenge, 'b').nightActions?.history).toEqual([
            { phase: 'DAY', round: game.dayCount, eliminated: ['a', 'b'], hunterTargetId: 'b', tied: false, tally: { a: 1 } },
        ]);
        expect(actionPatch(revenge, 'b', 'revenge', 'c')).toBeNull();
        expect(actionPatch(revenge, 'a', 'revenge', 'b')).toMatchObject({ winner: 'VILLAGERS' });
    });

    it('prevents duplicate submissions and attacks on pack mates', () => {
        const game = room('WOLF');
        expect(actionPatch(game, 'a', 'hunt', 'b')).toBeNull();
        game.nightActions.wolfVotes.a = 'c';
        expect(actionPatch(game, 'a', 'hunt', 'd')).toBeNull();
    });
});

function splitVote(): GameState {
    return { ...room('VILLAGER'), status: 'DAY', dayCount: 1, dayVotes: { a: 'b', b: 'a', c: 'a', d: 'b' } };
}

describe('Last defense', () => {
    it('gives the pair 15 seconds, then lets only the jury choose between them', () => {
        vi.useFakeTimers();
        try {
            const day = splitVote();
            const jury = { ...day, ...nextPhase(day) };
            expect(jury.status).toBe('DAY');
            expect(jury.phaseEndTime).toBe(Date.now() + 30000);
            expect(votingOpensAt(jury)).toBe(Date.now() + 15000);
            expect(jury.dayVotes).toEqual({});
            expect(actionPatch(jury, 'c', 'vote', 'a')).toBeNull();
            useGameStore.setState({ game: jury, playerId: 'b' });
            const host = render(<><DayPhase /><HostControls /></>);
            expect(screen.getByText('Last defense')).toBeVisible();
            act(() => vi.advanceTimersByTime(15000));
            expect(screen.queryByText('Host options')).toBeNull();
            expect(screen.queryAllByRole('button')).toHaveLength(0);
            expect(actionPatch(jury, 'b', 'vote', 'a')).toBeNull();
            expect(actionPatch(jury, 'c', 'vote', 'd')).toBeNull();
            expect(actionPatch(jury, 'c', 'vote', 'c')).toBeNull();
            expect(actionPatch(jury, 'c', 'vote', 'b')).toEqual({ 'dayVotes.c': 'b' });
            host.unmount();
            useGameStore.setState({ playerId: 'c' });
            const guest = render(<DayPhase />);
            expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['🌙A', '🌙B']);
            guest.unmount();
            jury.dayVotes.c = 'a';
            useGameStore.setState({ game: { ...jury } });
            render(<DayPhase />);
            expect(screen.getByRole('status')).toHaveTextContent('A');
            expect(screen.queryAllByRole('button')).toHaveLength(0);
            expect(actionPatch(jury, 'c', 'vote', 'b')).toBeNull();
            expect(everyoneVoted(jury)).toBe(false);
            jury.dayVotes.d = 'a';
            expect(everyoneVoted(jury)).toBe(true);
        } finally {
            vi.useRealTimers();
        }
    });

    it('rejects stale first votes even on identical deadlines and blocks the host shortcut', async () => {
        const day = splitVote();
        const jury = { ...day, ...nextPhase(day), phaseEndTime: Date.now() + 10000 };
        const tx = { get: async () => ({ data: () => jury }), update: vi.fn() };
        vi.mocked(runTransaction).mockImplementation((_db, execute) => execute(tx as unknown as Parameters<typeof execute>[0]));
        await expect(play({ ...day, phaseEndTime: jury.phaseEndTime }, 'c', 'vote', 'a')).rejects.toThrow('Phase changed');
        await play(jury, jury.hostId);
        expect(tx.update).not.toHaveBeenCalled();
    });

    it('spares both after a second tie or no votes and stores both counts once', () => {
        const day = splitVote();
        const jury = { ...day, ...nextPhase(day) };
        for (const dayVotes of [{}, { c: 'a', d: 'b' }] as Record<string, string>[]) {
            const night = { ...jury, ...nextPhase({ ...jury, dayVotes }) };
            expect(night.status).toBe('NIGHT');
            expect(night.dayCount).toBe(1);
            expect(night.nightActions.defense).toBeFalsy();
            expect(night.nightActions.history).toEqual([{
                phase: 'DAY', round: 1, eliminated: [], tally: { a: 2, b: 2 },
                juryTally: dayVotes.c ? { a: 1, b: 1 } : {}, tied: !!dayVotes.c,
            }]);
        }
    });

    it('bypasses runoffs outside Classic, with too few valid votes, or more than two tied leaders', () => {
        const day = splitVote();
        expect(nextPhase({ ...day, mode: 'BLITZ_WOLF' }).status).toBe('NIGHT');
        expect(nextPhase({ ...day, dayVotes: { a: 'b', b: 'a', c: 'c', d: 'missing' } }).status).toBe('NIGHT');
        expect(nextPhase({ ...day, dayVotes: { a: 'b', b: 'a', c: 'd', d: 'c' } }).status).toBe('NIGHT');
        day.players.e = { ...day.players.c, id: 'e' };
        day.players.f = { ...day.players.d, id: 'f' };
        expect(nextPhase({ ...day, dayVotes: { ...day.dayVotes, e: 'c', f: 'c' } }).status).toBe('NIGHT');
    });

    it('ignores forged finalist votes and keeps both records through a Hunter response', () => {
        const day = splitVote();
        day.players.a.role = 'HUNTER';
        const jury = { ...day, ...nextPhase(day), dayVotes: { c: 'a', d: 'c', a: 'b' } };
        const revenge = { ...jury, ...nextPhase(jury) };
        expect(revenge.status).toBe('HUNTER_REVENGE');
        expect(revenge.nightActions.defense).toBeFalsy();
        const result = nextPhase(revenge, 'b');
        expect(result.winner).toBe('VILLAGERS');
        expect(result.nightActions?.history).toEqual([{
            phase: 'DAY', round: 1, eliminated: ['a', 'b'], hunterTargetId: 'b', tied: false,
            tally: { a: 2, b: 2 }, juryTally: { a: 1 },
        }]);
    });
});

it('dismisses a private card without marking it read', () => {
    const dismiss = vi.fn();
    const acknowledge = vi.fn();
    const view = render(<RoleReveal role="WOLF" avatar="" onDismiss={dismiss} onContinue={acknowledge} />);
    view.container.querySelector('dialog')!.dispatchEvent(new Event('cancel'));
    expect(dismiss).toHaveBeenCalledOnce();
    expect(acknowledge).not.toHaveBeenCalled();
});

describe('simultaneous choices', () => {
    it('re-reads a conflicting vote quickly and guards against a changed phase', async () => {
        vi.useFakeTimers();
        try {
            const game = { ...room('VILLAGER'), status: 'DAY' as const };
            const current = { ...game, dayVotes: { b: 'a' } };
            const tx = { get: async () => ({ data: () => current }), update: vi.fn() };
            const clash = { code: 'failed-precondition', message: 'the stored version does not match the required base version' };
            const run = vi.mocked(runTransaction).mockClear().mockRejectedValueOnce(clash)
                .mockImplementation((_db, execute) => execute(tx as unknown as Parameters<typeof execute>[0]));
            const vote = expect(play(game, 'a', 'vote', 'b')).resolves.toBeUndefined();
            await vi.advanceTimersByTimeAsync(450);
            await vote;
            expect(run).toHaveBeenCalledTimes(2);
            expect(tx.update).toHaveBeenCalledWith(undefined, { 'dayVotes.a': 'b' });
            run.mockRejectedValueOnce(clash);
            const stale = expect(play(game, 'a', 'vote', 'b')).rejects.toThrow('Phase changed');
            current.phaseEndTime++;
            await vi.advanceTimersByTimeAsync(450);
            await stale;
            expect(tx.update).toHaveBeenCalledTimes(1);
        } finally { vi.useRealTimers(); }
    });

    it('stops a conflict retry when the deadline has passed', async () => {
        const game = { ...room('VILLAGER'), status: 'DAY' as const, phaseEndTime: Date.now() - 1 };
        const run = vi.mocked(runTransaction).mockClear().mockRejectedValueOnce({code: 'aborted'});
        await expect(play(game, 'a', 'vote', 'b')).rejects.toThrow('Voting closed');
        expect(run).toHaveBeenCalledTimes(1);
    });

    it('does not retry a denied write', async () => {
        const run = vi.mocked(runTransaction).mockClear().mockRejectedValueOnce({ code: 'permission-denied' });
        await expect(play(room('WOLF'), 'a', 'hunt', 'c')).rejects.toMatchObject({code: 'permission-denied'});
        expect(run).toHaveBeenCalledTimes(1);
    });
});
