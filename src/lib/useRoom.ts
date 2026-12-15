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
        const offline = () => setIssue('offline');
        let timeout = window.setTimeout(offline, 8000);
        if (!navigator.onLine) offline();
        window.addEventListener('offline', offline);
        window.addEventListener('online', retry);
        const unsubscribe = subscribeToGame(code, updated => {
            window.clearTimeout(timeout);
            if (!updated.players[playerId]) {
                setIssue('outsider');
                return;
            }
            setGame(updated);
            setRoom(updated);
            setIssue(null);
        }, problem => {
            window.clearTimeout(timeout);
            if (problem === 'offline') {
                timeout = window.setTimeout(offline, 2500);
            } else setIssue(problem);
        });
        return () => {
            window.clearTimeout(timeout);
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', retry);
            unsubscribe();
        };
    }, [code, playerId, setGame, attempt]);

    return { game: game?.id === code ? game : null, issue, retry };
}
