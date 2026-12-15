import { BookOpen, Moon, Sun } from 'lucide-react';
import type { GameState, PhaseRecord } from '../../types';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';

export function SeerNotes({ game, id }: { game: GameState; id: string }) {
    const { language } = useLanguageStore();
    const de = language === 'de';
    const checks = game.nightActions.checks?.[id];
    if (game.players[id]?.role !== 'SEER' || !checks?.length) return null;
    return <section className="space-y-2 rounded-xl bg-black/25 p-3 text-left">
        <h4 className="eyebrow">{de ? 'Meine Prüfungen' : 'My checks'}</h4>
        {game.nightActions.checksTrimmed?.[id] && <p className="text-sm text-slate-300">
            {de ? `Du siehst die letzten ${checks.length} Prüfungen.` : `Showing your latest ${checks.length} checks.`}
        </p>}
        {[...checks].reverse().map(check => <div key={check.round} className="flex items-center justify-between gap-2 text-sm">
            <span className="text-slate-300">{translations[language].game.night} {check.round}</span>
            <strong translate="no" className="flex-1">{game.players[check.targetId]?.name}</strong>
            <span className={check.wolf ? 'text-rose-200' : 'text-sky-200'}>
                {check.wolf ? translations[language].roles.WOLF : de ? 'Dorf' : 'Village'}
            </span>
        </div>)}
    </section>;
}

function RecordRow({ game, record }: { game: GameState; record: PhaseRecord }) {
    const { language } = useLanguageStore();
    const de = language === 'de';
    const day = record.phase === 'DAY';
    const name = (id: string) => game.players[id]?.name ?? '?';
    const outcome = record.speakerId ? (de ? 'Erstes Wort für ' : 'First speaker · ') + name(record.speakerId)
        : record.speakerId === null ? (de ? 'Keine Wahl des Wolfs. Alle bleiben.' : 'No speaker chosen by the wolf. Everyone stayed.')
        : record.eliminated.length ? (de ? 'Ausgeschieden · ' : 'Out · ') + record.eliminated.map(name).join(', ')
        : record.tied ? (de ? 'Gleichstand. Alle bleiben.' : 'Tie. Everyone stayed.')
        : record.juryTally ? (de ? 'Keine Stimmen der Jury. Beide bleiben.' : 'No jury votes. Both stayed.')
        : day ? (de ? 'Keine Stimmen.' : 'No votes cast.')
        : de ? 'Alle haben überlebt.' : 'Everyone survived.';
    return <li className="border-t border-slate-400/20 py-3 space-y-2">
        <div className="flex gap-2 items-center text-xs text-slate-300">
            {day ? <Sun size={15} className="text-amber-200"/> : <Moon size={15} className="text-sky-200"/>}
            {day ? translations[language].game.day : translations[language].game.night} {record.round}
        </div>
        <p className="font-semibold">{outcome}</p>
        {record.hunterTargetId && <p>{de ? 'Wahl des Jägers · ' : 'Hunter’s choice · '}{name(record.hunterTargetId)}</p>}
        {day && record.tally && <>
            {record.juryTally && <h4 className="eyebrow">{de ? 'Erste Wahl' : 'First vote'}</h4>}
            <Tally game={game} votes={record.tally} />
            {record.juryTally && <>
                <h4 className="eyebrow">{de ? 'Jurywahl' : 'Jury vote'}</h4>
                <Tally game={game} votes={record.juryTally} />
            </>}
        </>}
    </li>;
}

function Tally({ game, votes }: { game: GameState; votes: Record<string, number> }) {
    const name = (id: string) => game.players[id]?.name ?? '?';
    const tally = Object.entries(votes).sort((a,b) => b[1] - a[1]);
    const total = tally.reduce((n, [, count]) => n + count, 0);
    return <>
        {tally.map(([id,count]) => <div key={id} className="grid grid-cols-[minmax(0,1fr)_1fr_2ch] items-center gap-3">
            <span translate="no">{name(id)}</span>
            <div className="h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-200" style={{ width: count * 100 / total + '%' }} /></div>
            <strong className="tabular-nums text-right">{count}</strong>
        </div>)}
    </>;
}

// Only completed public events enter this view. Ballots in progress and personal
// checks have no place in a recap that can be read aloud at the table.
export function Journal({ game }: { game: GameState }) {
    const de = useLanguageStore(s => s.language === 'de');
    const history = game.nightActions.history;
    if (!history?.length) return null;
    return <details className="rounded-xl bg-slate-950/60 px-4 text-left text-sm border border-white/10">
        <summary className="cursor-pointer py-3 font-semibold text-slate-100">
            <BookOpen className="inline mx-1" size={16} aria-hidden /> {de ? 'Spielverlauf' : 'Game story'}
        </summary>
        {game.nightActions.historyTrimmed && <p className="pb-3 text-slate-300">
            {de ? 'Einige ältere Phasen sind nicht mehr im Spielverlauf.' : 'Some older phases are no longer in the game story.'}
        </p>}
        <ol>{[...history].reverse().map(entry =>
            <RecordRow key={entry.phase + entry.round} game={game} record={entry} />)}
        </ol>
    </details>;
}
