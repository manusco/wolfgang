import { useEffect, useState } from 'react';
import type { GameState } from '../../types';
import { votingOpensAt } from '../../lib/phaseService';

export function useDiscussion(game: GameState | null) {
    const opens = game ? votingOpensAt(game) : 0;
    const [, refresh] = useState(0);
    const remaining = Math.max(0, opens - Date.now());
    useEffect(() => {
        if (!remaining) return;
        const timer = window.setTimeout(() => refresh(value => value + 1), remaining % 1000 || 1000);
        return () => clearTimeout(timer);
    }, [remaining]);
    return Math.ceil(remaining / 1000);
}
