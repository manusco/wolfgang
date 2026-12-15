import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useGameStore } from '../../store/gameStore';
import { useLanguageStore } from '../../store/languageStore';
import { GameState, Role } from '../../types';
import { NightPhase } from './NightPhase';
import { DayPhase } from './DayPhase';
import { HostControls } from './HostControls';
import { RoleReveal } from './RoleReveal';
import { actionPatch, nextPhase, play } from '../../lib/phaseService';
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
