import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { Lobby } from './Lobby';
import { Landing } from './Landing';
import { Game } from './Game';
import { useLanguageStore } from '../store/languageStore';
import { useGameStore } from '../store/gameStore';
import { translations } from '../i18n/translations';
import { loadSession } from '../lib/sessionStorage';

const { createGame, subscribeToGame } = vi.hoisted(() => ({
    createGame: vi.fn().mockResolvedValue('ABCD'),
    subscribeToGame: vi.fn(),
}));
vi.mock('../lib/firebase', () => ({ db: {} }));
vi.mock('../lib/gameService', () => ({ createGame, subscribeToGame }));

it.each(['de', 'en'] as const)('creates a lobby and returns as host in %s without registering twice', async lang => {
    vi.stubGlobal('scrollTo', vi.fn());
    useLanguageStore.getState().setLanguage(lang);
    const t = translations[lang];
    subscribeToGame.mockImplementation((id, update) => {
        const hostId = useGameStore.getState().playerId!;
        update({ id, status: 'LOBBY', mode: 'CLASSIC', hostId, nightActions: {},
            players: { [hostId]: { id: hostId, name: 'Max', avatar: 'X' } },
        });
        return () => {};
    });
    const view = render(<MemoryRouter initialEntries={['/create']}>
        <Routes>
            <Route path="/create" element={<Lobby isHost />} />
            <Route path="/" element={<Landing />} />
            <Route path="/game/:gameId" element={<Game />} />
        </Routes>
    </MemoryRouter>);
    fireEvent.change(screen.getByLabelText(t.lobby.enterName), { target: { value: ' Max ' } });
    fireEvent.click(screen.getByText(t.lobby.openLobby));
    expect(await screen.findByText(t.lobby.startGame)).toBeDisabled();
    const seat = loadSession();
    expect(seat).toMatchObject({ isHost: true, playerName: 'Max', roomCode: 'ABCD' });
    fireEvent.click(screen.getByText(lang === 'de' ? 'Startseite' : 'Home'));
    fireEvent.click(screen.getByText(t.landing.rejoinGame));
    expect(await screen.findByText(t.lobby.startGame)).toBeDisabled();
    expect(loadSession()?.playerId).toBe(seat?.playerId);
    expect(createGame).toHaveBeenCalledTimes(1);
    view.unmount();
    createGame.mockClear();
    useGameStore.getState().reset();
    vi.unstubAllGlobals();
});
