import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { subscribeToGame } from './gameService';
import type { GameState } from '../types';

type Issue = 'missing' | 'outsider' | 'offline' | 'error';

// A single listener owns both initial recovery and subsequent room updates.
// Cached snapshots cannot prove membership or that the room still exists.
export function useRoom(code: string | undefined, playerId: string | null) {
    const setGame = useGameStore(state => state.setGame);
    const [game, setRoom] = useState<GameState | null>(null);
    const [issue, setIssue] = useState<Issue | null>(null);
    const [attempt, setAttempt] = useState(0);
    const retry = () => setAttempt(n => n + 1);

    useEffect(() => {
        setRoom(null);
        setIssue(null);
        if (!code || !/^[A-HJ-NP-Z]{4}$/.test(code)) {
            setIssue('missing');
            return;
        }
        if (!playerId) {
            setIssue('outsider');
            return;
        }
        let live = true;
        let disconnected = navigator.onLine === false;
        let hiddenAt: number | null = document.hidden ? Date.now() : null;
        let confirmed = false;
        const showOffline = () => setIssue('offline');
        // A cache hit at startup is normal. Bound the total wait even if
        // repeated metadata events arrive while the radio is struggling.
        let timeout: number | undefined = window.setTimeout(showOffline, 8000);
        const offline = () => {
            disconnected = true;
            window.clearTimeout(timeout);
            showOffline();
        };
        const visibility = () => {
            if (document.hidden) {
                hiddenAt = Date.now();
                return;
            }
            if (navigator.onLine === false) offline();
            else if (disconnected || (hiddenAt !== null && Date.now() - hiddenAt >= 8000)) retry();
            hiddenAt = null;
        };
        const restored = (event: PageTransitionEvent) => {
            if (event.persisted) retry();
        };
        if (disconnected) offline();
        document.addEventListener('visibilitychange', visibility);
        window.addEventListener('pageshow', restored);
        window.addEventListener('offline', offline);
        window.addEventListener('online', retry);
        const unsubscribe = subscribeToGame(code, updated => {
            if (!live || disconnected) return;
            window.clearTimeout(timeout);
            timeout = undefined;
            confirmed = true;
            hiddenAt = document.hidden ? Date.now() : null;
            if (!Object.prototype.hasOwnProperty.call(updated.players, playerId)) {
                setIssue('outsider');
                return;
            }
            setGame(updated);
            setRoom(updated);
            setIssue(null);
        }, problem => {
            if (!live) return;
            if (problem === 'offline') {
                if (confirmed && timeout === undefined) timeout = window.setTimeout(showOffline, 2500);
                return;
            }
            window.clearTimeout(timeout);
            setIssue(problem);
        });
        return () => {
            live = false;
            window.clearTimeout(timeout);
            document.removeEventListener('visibilitychange', visibility);
            window.removeEventListener('pageshow', restored);
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', retry);
            unsubscribe();
        };
    }, [code, playerId, setGame, attempt]);

    return { game: game?.id === code ? game : null, issue, retry };
}
