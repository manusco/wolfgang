import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { modes } from '../i18n/modes';
import { Lobby } from './Lobby';
import { Landing } from './Landing';
import { Game } from './Game';
import { useLanguageStore } from '../store/languageStore';
import { useGameStore } from '../store/gameStore';
import { translations } from '../i18n/translations';
import { SeatRecovery } from './SeatRecovery';
import { loadSession, saveSession, exportSeat } from '../lib/sessionStorage';

const { createGame, joinGame, subscribeToGame } = vi.hoisted(() => ({
    joinGame: vi.fn().mockResolvedValue(true),
    createGame: vi.fn().mockResolvedValue('ABCD'),
    subscribeToGame: vi.fn(),
}));
vi.mock('../lib/firebase', () => ({ db: {} }));
vi.mock('../lib/gameService', () => ({ createGame, joinGame, subscribeToGame }));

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
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Denied'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const share = screen.getByRole('button', { name: lang === 'de' ? 'Link teilen' : 'Share link' });
    fireEvent.click(share);
    const invitation = window.location.origin + '/join?code=ABCD';
    expect(writeText).toHaveBeenCalledWith(invitation);
    await screen.findByText(lang === 'de' ? 'Link kopiert' : 'Link copied');
    fireEvent.click(share);
    expect(await screen.findByDisplayValue(invitation)).toHaveAttribute('readonly');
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

it.each(['/', '/join?code=abcd'])('joins from %s with just a room code and a name', async path => {
    useLanguageStore.getState().setLanguage('en');
    const view = render(<MemoryRouter initialEntries={[path]}><Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/join" element={<Lobby isHost={false} />} />
        <Route path="/game/:gameId" element={<p>Joined</p>} />
    </Routes></MemoryRouter>);
    if (path === '/') {
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a bcD' } });
        expect(screen.getByRole('textbox')).toHaveValue('ABCD');
        fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    }
    expect(screen.getByRole('textbox')).toHaveAccessibleName('Your Name');
    expect(screen.getByText('ABCD')).toBeVisible();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: ' Bea ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByText('Joined')).toBeVisible();
    expect(joinGame).toHaveBeenLastCalledWith('ABCD', expect.any(String), 'Bea', '');
    view.unmount();
    useGameStore.getState().reset();
});

it('keeps invalid invitations editable without sending a join', () => {
    const view = render(<MemoryRouter initialEntries={['/join?code=0000']}><Lobby isHost={false} /></MemoryRouter>);
    expect(screen.getByLabelText('Room Code')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
    view.unmount();
});

it('explains the Classic opening at each roster size', () => {
    expect(modes('en', 4).CLASSIC[1]).toMatch(/nobody dies/i);
    expect(modes('en', 5).CLASSIC[1]).not.toMatch(/witch/i);
    expect(modes('en', 6).CLASSIC[1]).toMatch(/witch/i);
    expect(modes('en', 8).CLASSIC[1]).toMatch(/hunter/i);
});

it('protects an active memory-only seat even when a previous seat is still readable', async () => {
    useLanguageStore.getState().setLanguage('en');
    saveSession({ roomCode: 'ABCD', playerId: 'player_1_2_3_4', playerName: 'Alex', playerAvatar: '', isHost: true });
    const file = { size: 512, text: async () => exportSeat() };
    useGameStore.setState({ roomCode: 'WXYZ', playerId: 'player_1_2_3_4', persistence: 'memory' });
    const view = render(<MemoryRouter><SeatRecovery /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Import game seat'), { target: { files: [file] } });
    expect(await screen.findByRole('status')).toHaveTextContent('A different game seat is already saved');
    expect(useGameStore.getState().roomCode).toBe('WXYZ');
    view.unmount();
    useGameStore.getState().reset();
});
