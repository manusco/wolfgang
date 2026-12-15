import { useState } from 'react';
import { useLanguageStore } from '../../store/languageStore';
import type { GameState } from '../../types';

interface Props { game: GameState; id: string }

// A spectator keeps one guess in this tab. The room never receives it.
export function GhostPrediction({ game, id }: Props) {
    const de = useLanguageStore(s => s.language === 'de');
    const deal = game.nightActions.readySince;
    const key = 'wolfgang-ghost-' + game.id + '-' + id;
    const [guess, setGuess] = useState<{deal: number; round: number; target: string} | null>(() => {
        try { return JSON.parse(sessionStorage.getItem(key) ?? 'null'); }
        catch { return null; }
    });
    if (!deal || game.players[id]?.isAlive !== false) return null;
    const pick = guess?.deal === deal && game.players[guess.target] ? guess : null;
    const closed = pick && game.nightActions.history?.find(h => h.phase === 'DAY' && h.round === pick.round);
    const voting = game.status === 'DAY' && !game.nightActions.defense;
    if (!voting && !closed) return null;
    return <div className="rounded-xl bg-slate-950/60 p-3 text-sm text-left space-y-2">
        {closed && pick && <p role="status">
            {closed.eliminated[0] === pick.target
                ? (de ? 'Richtig getippt! ' : 'You called it! ')
                : (de ? 'Dein letzter Tipp · ' : 'Your last guess · ')}
            <strong translate="no">{game.players[pick.target].name}</strong>
        </p>}
        {voting && <label className="block space-y-2">
            <span className="font-semibold">{de ? 'Wen wählt das Dorf ab?' : 'Who will the village vote out?'}</span>
            <select className="w-full min-h-11 rounded-lg bg-slate-800 border border-slate-500 px-2"
                value={pick?.round === game.dayCount ? pick.target : ''}
                onChange={event => {
                    const value = { deal, round: game.dayCount, target: event.target.value };
                    setGuess(value);
                    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* Memory still works. */ }
                }}>
                <option value="">{de ? 'Privater Tipp' : 'Private guess'}</option>
                {Object.values(game.players).filter(p => p.isAlive).map(p =>
                    <option key={p.id} value={p.id}>{p.avatar} {p.name}</option>)}
            </select>
            <span className="block text-slate-300">{de ? 'Nur auf deinem Handy. Zählt nicht als Stimme.' : 'Only on this phone. Your guess has no voting power.'}</span>
        </label>}
    </div>;
}
