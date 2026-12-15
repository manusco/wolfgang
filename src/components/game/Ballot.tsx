import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { GameState } from '../../types';
import { play, type Action } from '../../lib/phaseService';
import { isProtectedOpening } from '../../lib/gameLogic';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import { Button } from '../ui/Button';

const labels = {
    en: { vote: 'Vote out', inspect: 'Inspect', hunt: 'Choose', poison: 'Poison', heal: 'Protect the village tonight', predict: 'Predict', revenge: 'Eliminate' },
    de: { vote: 'Abwählen', inspect: 'Prüfen', hunt: 'Wählen', poison: 'Vergiften', heal: 'Dorf heute Nacht schützen', predict: 'Tipp abgeben', revenge: 'Mitnehmen' },
};

export function Ballot({ game, id, action, saved, receipt, allowHeal }: {
    game: GameState; id: string; action: Action; saved?: string | null; receipt?: string; allowHeal?: boolean;
}) {
    const { language } = useLanguageStore();
    const de = language === 'de';
    const [selected, setSelected] = useState('');
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    const [expired, setExpired] = useState(() => Date.now() >= game.phaseEndTime);
    useEffect(() => {
        const timer = window.setTimeout(() => setExpired(true), Math.max(0, game.phaseEndTime - Date.now()));
        return () => clearTimeout(timer);
    }, [game.phaseEndTime]);
    const sprint = game.mode === 'SURVIVAL_SPRINT';
    const speakerPick = isProtectedOpening(game) && (action === 'hunt' || action === 'predict');
    const finalists = action === 'vote' && game.nightActions.defense?.finalists;
    const targets = Object.values(game.players).filter(p => p.isAlive && (!finalists || finalists.includes(p.id)) && (speakerPick ||
        (p.id !== id && (action !== 'hunt' || sprint || p.role !== 'WOLF'))));
    const choice = allowHeal && selected === id ? 'heal' : action;

    async function confirm() {
        setPending(true);
        setFailed(false);
        try {
            await play(game, id, choice, selected);
        } catch {
            setFailed(true);
        } finally {
            setPending(false);
        }
    }

    if (expired) return <p role="status">{de ? 'Zeit abgelaufen. Warte auf das Ergebnis…' : 'Time’s up. Waiting for the result…'}</p>;
    if (saved) return (
        <div role="status" className="rounded-xl bg-emerald-500/10 p-4 text-emerald-100 break-words">
            <Check aria-hidden className="inline mr-2 w-5" />
            {(saved !== id || speakerPick) && <strong translate="no">{game.players[saved]?.name} · </strong>}
            {receipt ?? (de ? 'Wahl gespeichert.' : 'Choice saved.')}
            <p className="text-sm mt-2">{action === 'inspect' ? (de ? 'Öffne „Meine Rolle“, um das Ergebnis zu sehen.' :
                'Open “My role” to see your result.') : (de ? 'Warte auf das Ergebnis. Es erscheint automatisch.' : 'Wait for the result. It appears automatically.')}</p>
        </div>
    );

    return (
        <div className="space-y-3">
            {allowHeal && <button className="w-full min-h-12 p-3 rounded-xl border border-emerald-300/40 aria-pressed:bg-emerald-800 hover:border-emerald-300"
                aria-pressed={selected === id} disabled={pending} onClick={() => setSelected(id)}>
                {labels[language].heal}
            </button>}
            {action !== 'heal' && <div className="grid grid-cols-2 gap-2">
                {targets.map(p => {
                    const votes = action === 'hunt' && !sprint ? Object.values(game.nightActions.wolfVotes).filter(v => v === p.id).length : 0;
                    return <button key={p.id} disabled={pending} aria-pressed={selected === p.id}
                        onClick={() => setSelected(p.id)}
                        className="min-h-14 py-3 px-2 rounded-xl border border-white/15 bg-white/5 transition hover:bg-white/10 active:scale-95 aria-pressed:border-amber-300 aria-pressed:bg-amber-300/15 [overflow-wrap:anywhere]">
                        <span aria-hidden className="block text-xl">{p.avatar}</span>
                        <span translate="no">{p.name}</span>
                        {selected === p.id && <Check aria-hidden className="inline ml-1 w-4 text-amber-200" />}
                        {action === 'vote' && game.accusedPlayerId === p.id && <span className="block text-xs text-amber-200">{translations[language].day.accused}</span>}
                        {votes > 0 && <span className="block text-xs">🐺 × {votes}</span>}
                    </button>;
                })}
            </div>}
            {selected && <div className="sticky bottom-2 bg-midnight-blue rounded-xl p-1 shadow-xl">
                {failed && <p role="alert" className="p-2 text-sm text-red-200">{de ? 'Nicht gespeichert. Prüfe deine Verbindung und versuche es erneut.' : 'Could not save. Check your connection and try again.'}</p>}
                <Button className="w-full whitespace-normal [overflow-wrap:anywhere]" disabled={pending} onClick={confirm}>
                    {pending ? (de ? 'Speichern…' : 'Saving…') : <>
                        {choice === 'heal' && (de ? 'Bestätigen · ' : 'Confirm · ')}
                        {labels[language][choice]}{' '}{choice !== 'heal' && <span translate="no">{game.players[selected]?.name}</span>}
                    </>}
                </Button>
            </div>}
        </div>
    );
}

export function Recap({ game, id }: { game: GameState; id: string }) {
    const de = useLanguageStore().language === 'de';
    const { recap, predictions } = game.nightActions;
    if (!recap) return null;
    const night = recap.phase === 'NIGHT';
    const prediction = night && game.mode !== 'ONE_SHOT_SEER' && predictions?.[id];
    if (recap.speakerId !== undefined) return <div className="border-l-2 border-amber-300/60 pl-3 text-sm text-slate-200 [overflow-wrap:anywhere]">
        {recap.speakerId ? <>
            {de ? 'Der Wolf hat ' : 'The wolf chose '}<strong translate="no">{game.players[recap.speakerId]?.name}</strong>
            {de ? ' für das erste Wort gewählt. Er durfte sich selbst wählen.' : ' to speak first. They could have picked themselves.'}
            {prediction && <p>{prediction === recap.speakerId ? (de ? 'Dein Tipp war richtig.' : 'You guessed correctly.') :
                (de ? 'Du hast auf jemand anderen getippt.' : 'You guessed someone else.')}</p>}
        </> : (de ? 'Der Wolf hat niemanden gewählt. Das Spiel hat die Reihenfolge festgelegt.' :
            'The wolf made no choice. The game picked a speaker instead.')}
    </div>;
    return <div className="border-l-2 border-amber-300/60 pl-3 text-sm text-slate-200 [overflow-wrap:anywhere]">
        <strong>{night ? (de ? 'Heute Nacht' : 'Overnight') : recap.juryTally ? (de ? 'Stichwahl' : 'Jury vote') : (de ? 'Abstimmung' : 'Village vote')} · </strong>
        {recap.eliminated.length ? <>
            {de ? 'Ausgeschieden' : 'Eliminated'} · <span translate="no">{recap.eliminated.map(key => game.players[key]?.name).join(', ')}</span>
        </> : recap.tied ? (de ? 'Gleichstand. Alle bleiben.' : 'Tie. Everyone stays.') :
            !night ? (de ? 'Keine Stimmen. Alle bleiben.' : 'No votes. Everyone stays.') :
            (de ? 'Niemand ist ausgeschieden.' : 'Nobody was eliminated.')}
        {prediction && <p>{recap.eliminated.includes(prediction) ? (de ? 'Dein Tipp war richtig.' : 'You guessed correctly.') :
            (de ? 'Dein Tipp hat überlebt.' : 'Your pick survived.')}</p>}
    </div>;
}
