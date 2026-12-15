import { MemoryRouter } from 'react-router-dom';
import { RoundTable } from '../RoundTable';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GameState } from '../../types';
import { useLanguageStore } from '../../store/languageStore';
import { Journal, SeerNotes } from './Journal';
import { GhostPrediction } from './GhostPrediction';

const game: GameState = {
    id: 'TEST', hostId: 's', status: 'DAY', mode: 'CLASSIC', dayCount: 2, phaseEndTime: Date.now() + 90000,
    players: {
        s: { name: 'Sage', id: 's', avatar: 'A', role: 'SEER', isAlive: false },
        b: { name: 'Basil', id: 'b', avatar: 'B', role: 'WOLF', isAlive: true },
        c: { name: 'Cora', id: 'c', avatar: 'C', role: 'VILLAGER', isAlive: true },
    },
    nightActions: {
        readySince: 500, wolfVotes: {}, witchHealUsed: false, witchPoisonUsed: false,
        witchSaved: false, witchPoisoned: null, seerCheck: null,
        checks: { s: [{ round: 1, targetId: 'b', wolf: true }] },
        history: [{ phase: 'DAY', round: 1, eliminated: [], tied: true, tally: { b: 2, c: 2 } }],
    },
    winner: null, hunterDeath: null, dayVotes: { b: 'c' },
};

beforeEach(() => {
    sessionStorage.clear();
    useLanguageStore.setState({language: 'en'});
});

describe('public story and personal clues', () => {
    it('shows only counts from closed ballots', () => {
        render(<Journal game={game} />);
        fireEvent.click(screen.getByText('Game story'));
        expect(screen.getAllByText('2')).toHaveLength(2);
        expect(screen.getByText(/Tie/)).toBeInTheDocument();
        expect(document.body).not.toHaveTextContent(/Sage|wolf|seer/i);
    });
    it('keeps checked alignments scoped to the Seer', () => {
        const { rerender } = render(<SeerNotes game={game} id="c" />);
        expect(document.body).not.toHaveTextContent('Basil');
        rerender(<SeerNotes game={game} id="s" />);
        expect(document.body).toHaveTextContent('Basil');
        expect(document.body).toHaveTextContent(/wolf/i);
    });
    it('keeps spectator guesses on this phone, scores the closed vote and resets on redeal', () => {
        const { rerender } = render(<GhostPrediction game={game} id="s" />);
        fireEvent.change(screen.getByRole('combobox'), {target:{value:'b'}});
        expect(game.dayVotes).toEqual({b:'c'});
        const finished: GameState = { ...game, status: 'GAMEOVER', nightActions: { ...game.nightActions,
            history: [{ phase:'DAY', round:2, tied:false, eliminated:['b'], tally:{b:3} }] } };
        rerender(<GhostPrediction game={finished} id="s" />);
        expect(document.body).toHaveTextContent(/You called it/);
        rerender(<GhostPrediction game={{ ...finished, nightActions: { ...finished.nightActions, readySince: 510 } }} id="s" />);
        expect(document.body).not.toHaveTextContent(/You called it/);
    });
});

it('makes the jury verdict distinct from the original split', () => {
    const defense: GameState = { ...game, nightActions: { ...game.nightActions,
        history: [{ phase:'DAY', round:1, eliminated:['c'], tied:false, tally: { b:2, c:2 }, juryTally:{ c:2 } }] } };
    render(<Journal game={defense} />);
    fireEvent.click(screen.getByText('Game story'));
    expect(screen.getByText('First vote')).toBeInTheDocument();
    expect(screen.getByText('Jury vote')).toBeInTheDocument();
    expect(screen.getAllByText('2')).toHaveLength(3);
});

it.each([
    ['s', 'WEREWOLVES', 'Your team lost', 'Bring everyone back to the lobby'],
    ['b', 'WEREWOLVES', 'Your team won', 'Request another round'],
    ['s', 'VILLAGERS', 'Your team won', 'Bring everyone back to the lobby'],
    ['b', 'VILLAGERS', 'Your team lost', 'Request another round'],
] as const)('shows personal outcome for %s when %s win', (id, winner, outcome, action) => {
    const ended: GameState = { ...game, status: 'GAMEOVER', winner };
    const view = (archived: boolean) => <MemoryRouter>
        <RoundTable game={ended} player={game.players[id]} archived={archived} seen reveal={() => {}} />
    </MemoryRouter>;
    const { rerender } = render(view(false));
    expect(screen.getByText(outcome)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: action })).toBeVisible();
    rerender(view(true));
    expect(screen.getByText(outcome)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
});

it('distinguishes a silent jury from a missing first vote', () => {
    render(<Journal game={{ ...game, nightActions: { ...game.nightActions,
        history: [{ phase:'DAY', round:1, eliminated:[], tied:false, tally: { b:2, c:2 }, juryTally:{} }] } }} />);
    fireEvent.click(screen.getByText('Game story'));
    expect(screen.getByText('No jury votes. Both stayed.')).toBeVisible();
    expect(screen.getAllByText('2')).toHaveLength(2);
});
