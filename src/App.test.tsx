import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { useLanguageStore } from './store/languageStore';

describe('App', () => {
    // Vite transforms the lazy route modules on first navigation in a cold worker.
    const routeLoad = { timeout: 4000 };
    beforeEach(() => {
        window.history.replaceState(null, '', '/');
        useLanguageStore.getState().setLanguage('en');
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('shows the landing and loads an invited guest form without losing the code', async () => {
        render(<App />);
        const code = screen.getByRole('textbox', { name: 'Code from your host' });
        fireEvent.change(code, { target: { value: 'abcd' } });
        fireEvent.click(screen.getByRole('button', { name: 'Join' }));

        expect(await screen.findByRole('textbox', { name: 'Your Name' }, routeLoad)).toBeVisible();
        expect(window.location.search).toBe('?code=ABCD');
        expect(screen.getByRole('link', { name: 'Imprint & Privacy' })).toBeVisible();
    });

    it('loads the host form directly', async () => {
        window.history.replaceState(null, '', '/create');
        render(<App />);

        expect(await screen.findByRole('heading', { name: 'Classic' }, routeLoad)).toBeVisible();
        expect(screen.getByText('Recommended for beginners')).toBeVisible();
        expect(screen.queryAllByRole('radio')).toHaveLength(0);
        const toggle = screen.getByRole('button', { name: 'Compare modes' });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(toggle);
        expect(screen.getByRole('group', { name: 'Game mode' })).toBeVisible();
        expect(screen.getAllByRole('radio')).toHaveLength(5);
        expect(screen.getByRole('radio', { name: 'Classic' })).toBeChecked();
        const blitz = screen.getByRole('radio', { name: 'Blitz Wolf' });
        expect(blitz).toHaveAccessibleDescription(/15 seconds/);
        fireEvent.click(blitz);
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        expect(screen.getByRole('heading', { name: 'Blitz Wolf' })).toBeVisible();
        expect(toggle).toHaveFocus();
        expect(screen.queryAllByRole('radio')).toHaveLength(0);
        expect(window.location.pathname).toBe('/create');
        expect(screen.getByRole('button', { name: 'Open Lobby' })).toBeDisabled();
    });

    it('loads a direct room link and offers the guest recovery action', async () => {
        window.history.replaceState(null, '', '/game/ZZZZ');
        render(<App />);

        expect(await screen.findByText(/No seat found/, {}, routeLoad)).toBeVisible();
        expect(screen.getByRole('button', { name: 'Join Game' })).toBeVisible();
    });
});
