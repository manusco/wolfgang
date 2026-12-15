import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WaitingRoom } from './Lobby';
import { useLanguageStore } from '../store/languageStore';
import { useGameStore } from '../store/gameStore';
import { changeMode } from '../lib/changeMode';
import type { GameState } from '../types';

const tx = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn() }));
vi.mock('../lib/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
    doc: (_db: unknown, _path: string, id: string) => id,
    runTransaction: (_db: unknown, callback: (transaction: typeof tx) => unknown) => callback(tx),
}));

const room: GameState = {
    id: 'ABCD', hostId: 'host', mode: 'CLASSIC', status: 'LOBBY',
    phaseEndTime: 0, dayCount: 0, winner: null, hunterDeath: null, dayVotes: {},
    nightActions: {
        wolfVotes: {}, seerCheck: null, witchSaved: false, witchPoisoned: null,
        witchHealUsed: false, witchPoisonUsed: false,
    },
    players: Object.fromEntries(['host', 'guest', 'third', 'fourth'].map(id =>
        [id, { id, name: id, avatar: 'X', isAlive: true, role: 'VILLAGER' }])),
};

it.each(['en', 'de'] as const)('previews mode changes and only updates the mode in %s', async language => {
    const de = language === 'de';
    useLanguageStore.getState().setLanguage(language);
    useGameStore.getState().setPlayerId('host');
    tx.update.mockClear();
    tx.get.mockResolvedValue({ data: () => room });
    const view = render(<MemoryRouter><WaitingRoom game={room} /></MemoryRouter>);
    fireEvent.click(screen.getByText(de ? 'Modus ändern' : 'Change mode'));
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.getByRole('radio', { name: de ? 'Klassisch' : 'Classic' })).toBeChecked();
    const blitz = screen.getByRole('radio', { name: de ? 'Blitz-Wolf' : 'Blitz Wolf' });
    fireEvent.click(blitz);
    expect(blitz).toBeChecked();
    expect(screen.getByText(/15 (Sekunden|seconds)/)).toBeVisible();
    expect(screen.getByText(de ? 'Spiel starten' : 'Start Game')).toBeDisabled();
    expect(tx.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(de ? 'Modus übernehmen' : 'Apply mode'));
    await waitFor(() => expect(tx.update).toHaveBeenCalledWith('ABCD', { mode: 'BLITZ_WOLF' }));
    // The transaction has committed, but the host still sees the previous snapshot.
    expect(screen.queryByText(de ? 'Modus ändern' : 'Change mode')).toBeNull();
    expect(blitz).toBeDisabled();
    expect(screen.getByRole('button', { name: de ? 'Spiel starten' : 'Start Game' })).toBeDisabled();
    view.rerender(<MemoryRouter><WaitingRoom game={{ ...room, mode: 'BLITZ_WOLF' }} /></MemoryRouter>);
    expect(screen.getByText(de ? 'Spiel starten' : 'Start Game')).toBeEnabled();
    fireEvent.click(screen.getByText(de ? 'Modus ändern' : 'Change mode'));
    expect(screen.getByRole('radio', { name: de ? 'Blitz-Wolf' : 'Blitz Wolf' })).toBeChecked();
    view.unmount();
});

it.each(['en', 'de'] as const)('announces new rules to seated guests in %s', language => {
    const de = language === 'de';
    useLanguageStore.getState().setLanguage(language);
    useGameStore.getState().setPlayerId('guest');
    const view = render(<MemoryRouter><WaitingRoom game={room} /></MemoryRouter>);
    expect(screen.queryByText(de ? 'Modus ändern' : 'Change mode')).toBeNull();
    view.rerender(<MemoryRouter><WaitingRoom game={{ ...room, mode: 'BLITZ_WOLF' }} /></MemoryRouter>);
    expect(screen.getByText(de ? /Host hat den Modus geändert/ : /Host changed the mode to/)).toBeVisible();
    expect(screen.getByText(/15 (Sekunden|seconds)/)).toBeVisible();
    view.unmount();
});

it('prevents a guest, stale selection or old lobby from overriding a deal', async () => {
    tx.update.mockClear();
    tx.get.mockResolvedValue({ data: () => room });
    await expect(changeMode(room, 'guest', 'THE_ACCUSED')).rejects.toThrow();
    tx.get.mockResolvedValue({ data: () => ({ ...room, mode: 'ONE_SHOT_SEER' }) });
    await expect(changeMode(room, 'host', 'THE_ACCUSED')).rejects.toThrow();
    tx.get.mockResolvedValue({ data: () => ({ ...room, status: 'NIGHT' }) });
    await expect(changeMode(room, 'host', 'THE_ACCUSED')).rejects.toThrow();
    expect(tx.update).not.toHaveBeenCalled();
});

it('allows retry or cancel after a rejected mode change', async () => {
    useLanguageStore.getState().setLanguage('en');
    useGameStore.getState().setPlayerId('host');
    tx.get.mockRejectedValueOnce(new Error('offline'));
    const view = render(<MemoryRouter><WaitingRoom game={room} /></MemoryRouter>);
    fireEvent.click(screen.getByText('Change mode'));
    fireEvent.click(screen.getByRole('radio', { name: 'Blitz Wolf' }));
    fireEvent.click(screen.getByText('Apply mode'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mode unchanged');
    expect(screen.getByRole('radio', { name: 'Blitz Wolf' })).toBeEnabled();
    expect(screen.getByText('Apply mode')).toBeEnabled();
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.getByRole('button', { name: 'Change mode' })).toHaveFocus();
    expect(screen.getByText('Start Game')).toBeEnabled();
    view.unmount();
});

it('does not silently remove a replacement in a seat while confirmation is open', async () => {
    useLanguageStore.getState().setLanguage('en');
    useGameStore.getState().setPlayerId('host');
    const changed = { ...room, players: { ...room.players, guest: { ...room.players.guest, name: 'New arrival' } } };
    tx.get.mockResolvedValue({ data: () => changed });
    tx.update.mockClear();
    const view = render(<MemoryRouter><WaitingRoom game={room} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Remove guest' }));
    view.rerender(<MemoryRouter><WaitingRoom game={changed} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The mode or players changed');
    expect(tx.update).not.toHaveBeenCalled();
    view.unmount();
});
