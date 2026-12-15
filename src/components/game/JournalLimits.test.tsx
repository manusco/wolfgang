import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { actionPatch, nextPhase } from '../../lib/phaseService';
import { useLanguageStore } from '../../store/languageStore';
import type { GameState, SeerCheck } from '../../types';
import { Journal, SeerNotes } from './Journal';

vi.mock('../../lib/firebase', () => ({ db: {} }));

function longDeal(rounds: number) {
    let game: GameState = {
        id: 'TEST', hostId: 'wolf', status: 'NIGHT', mode: 'CLASSIC', phaseEndTime: Date.now() + 30000,
        players: Object.fromEntries(['wolf', 'seer', 'c', 'd'].map(id => [id, {
            id, name: id, avatar: 'X', isAlive: true, role: id === 'wolf' ? 'WOLF' : id === 'seer' ? 'SEER' : 'VILLAGER',
        }])),
        nightActions: { wolfVotes: { wolf: 'wolf' }, protectedOpening: true, witchHealUsed: false,
            witchPoisonUsed: false, witchSaved: false, witchPoisoned: null, seerCheck: null },
        dayVotes: {}, hunterDeath: null, winner: null, dayCount: 0,
    };
    for (let i = 0; i < rounds; i++) {
        const patch = actionPatch(game, 'seer', 'inspect', 'wolf') as Record<string, unknown>;
        game.nightActions.seerCheck = 'wolf';
        game.nightActions.checks = { seer: patch['nightActions.checks.seer'] as SeerCheck[] };
        if (patch['nightActions.checksTrimmed.seer']) game.nightActions.checksTrimmed = { seer: true };
        game = { ...game, ...nextPhase(game) };
        game = { ...game, ...nextPhase(game) };
    }
    return game;
}

describe('long deals', () => {
    it('bounds a stalled game while retaining the opening speaker and the newest outcomes', () => {
        const game = longDeal(60);
        expect(game.nightActions.history).toHaveLength(40);
        expect(game.nightActions.history?.[0].speakerId).toBe('wolf');
        expect(game.nightActions.history?.slice(-1)[0]).toMatchObject({ phase: 'DAY', round: 60 });
        expect(game.nightActions.checks?.seer).toHaveLength(20);
        expect(game.nightActions.checks?.seer[0].round).toBe(41);
        expect(game.nightActions.checks?.seer[19].round).toBe(60);
        game.nightActions.wolfVotes.wolf = 'c';
        const day = { ...game, ...nextPhase(game), dayVotes: { seer: 'wolf', d: 'wolf' } };
        const result = nextPhase(day);
        expect(result.winner).toBe('VILLAGERS');
        expect(result.nightActions?.history?.slice(-1)[0]).toMatchObject({ phase: 'DAY', round: 61, eliminated: ['wolf'] });
    });

    it('shows truncation only when an older record was removed, with private notice visible only to the Seer', () => {
        useLanguageStore.setState({ language: 'en' });
        const short = longDeal(20);
        const view = render(<><Journal game={short} /><SeerNotes game={short} id="seer" /></>);
        expect(screen.queryByText(/older|latest/i)).toBeNull();
        const game = longDeal(21);
        view.rerender(<><Journal game={game} /><SeerNotes game={game} id="c" /></>);
        expect(screen.getByText(/older phases/i)).toBeInTheDocument();
        expect(screen.queryByText(/latest 20 checks/i)).toBeNull();
        view.rerender(<SeerNotes game={game} id="seer" />);
        expect(screen.getByText(/latest 20 checks/i)).toBeVisible();
    });
});
