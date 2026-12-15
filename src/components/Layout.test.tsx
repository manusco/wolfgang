import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { useGameStore } from '../store/gameStore';
import { Layout } from './Layout';
import { useLanguageStore } from '../store/languageStore';

it('names each screen, moves focus on navigation and avoids duplicate disconnect messages', () => {
    vi.stubGlobal('scrollTo', vi.fn());
    useLanguageStore.getState().setLanguage('en');
    const view = render(<MemoryRouter><Routes><Route element={<Layout />}>
        <Route path="/" element={<Link to="/join">Join</Link>} />
        <Route path="/join" element={<Link to="/game/ABCD">Enter</Link>} />
        <Route path="/game/:id" element={<p role="status">Connection interrupted</p>} />
    </Route></Routes></MemoryRouter>);
    fireEvent.click(screen.getByText('Join'));
    expect(screen.getByRole('main')).toHaveFocus();
    expect(document.title).toMatch(/Join Game/);
    act(() => window.dispatchEvent(new Event('offline')));
    expect(screen.getByRole('status')).toHaveTextContent('Offline');
    fireEvent.click(screen.getByText('Enter'));
    expect(screen.getByRole('status')).toHaveTextContent('Connection interrupted');
    expect(document.title).toMatch(/Room ABCD/);
    act(() => useLanguageStore.getState().setLanguage('de'));
    expect(document.documentElement.lang).toBe('de');
    expect(document.title).toMatch(/Raum ABCD/);
    view.unmount();
    vi.unstubAllGlobals();
});

it('warns about memory-only and tab-only seats without exposing a private identity', () => {
    vi.stubGlobal('scrollTo', vi.fn());
    useLanguageStore.getState().setLanguage('en');
    useGameStore.setState({ roomCode: 'ABCD', persistence: 'memory' });
    const view = render(<MemoryRouter><Layout /></MemoryRouter>);
    expect(screen.getByRole('alert')).toHaveTextContent('don’t reload');
    act(() => useLanguageStore.getState().setLanguage('de'));
    expect(screen.getByRole('alert')).toHaveTextContent('lade die Seite nicht neu');
    act(() => useGameStore.setState({ persistence: 'tab' }));
    expect(screen.getByRole('alert')).toHaveTextContent('nur in diesem Tab');
    act(() => useGameStore.setState({ persistence: 'browser' }));
    expect(screen.queryByRole('alert')).toBeNull();
    view.unmount();
    useGameStore.getState().reset();
    vi.unstubAllGlobals();
});
