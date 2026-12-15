import { useGameStore } from '../../store/gameStore';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import { Card } from '../ui/Card';
import { GhostMode } from './GhostMode';
import { Ballot, Recap } from './Ballot';
import { useDiscussion } from './useDiscussion';

export function DayPhase() {
    const { game, playerId } = useGameStore();
    const { language } = useLanguageStore();
    const discussion = useDiscussion(game);
    if (!game || !playerId || !game.players[playerId]) return null;
    if (!game.players[playerId].isAlive) return <GhostMode game={game} id={playerId} />;
    const de = language === 'de';
    const voted = game.dayVotes[playerId];
    const alive = Object.values(game.players).filter(p => p.isAlive);
    const count = alive.filter(p => game.dayVotes[p.id]).length;
    const defense = game.nightActions.defense;
    const canDefend = game.mode === 'CLASSIC' && alive.length >= 4;
    const rule = canDefend && <details className="text-sm text-slate-300">
        <summary className="cursor-pointer py-3 text-sky-200">{de ? 'Was passiert bei Gleichstand?' : 'What happens on a tie?'}</summary>{de ?
        'Ab vier Stimmen dürfen sich zwei Personen mit gleicher Höchstzahl verteidigen. Die anderen stimmen dann einmal über beide ab. Bei jedem anderen Gleichstand bleiben alle.' :
        'If at least four people vote and two tie for first, they get a last defense. The others vote once between them. Any other tie keeps everyone in.'}</details>;
    if (defense) {
        const finalist = defense.finalists.includes(playerId);
        const jury = alive.filter(p => !defense.finalists.includes(p.id));
        const submitted = jury.filter(p => defense.finalists.includes(game.dayVotes[p.id])).length;
        return <Card className="p-4 space-y-4 border-amber-300/40">
            <h2 className="text-xl font-bold text-amber-200">{de ? 'Letzte Verteidigung' : 'Last defense'}</h2>
            <ol className="space-y-2">
                {defense.finalists.map((id, index) => <li key={id} className="flex items-center gap-3 rounded-xl bg-amber-300/10 px-3 py-2">
                    <span className="text-amber-200">{index + 1}.</span>
                    <strong translate="no" className="flex-1 [overflow-wrap:anywhere]">{game.players[id].name}</strong>
                    <span className="text-sm">{defense.tally[id]} {de ? 'Stimmen' : 'votes'}</span>
                </li>)}
            </ol>
            {discussion > 0 ? <>
                <p>{de ? 'Gleichstand. Verteidigt euch in dieser Reihenfolge mit je einem Satz.' :
                    'Tied for first. In this order, make your case in one sentence each.'}</p>
                <p className="text-amber-100">{finalist ? (de ? 'Du verteidigst dich. Nur die anderen stimmen ab.' :
                    'You’re defending yourself. Only the jury votes.') :
                    (de ? 'Du gehörst zur Jury. Hör beiden zu.' : 'You’re on the jury. Hear both sides.')}</p>
                <p className="tabular-nums">{de ? 'Die Stichwahl beginnt in ' : 'Jury voting opens in '}{discussion} s.</p>
            </> : finalist ? <p>{de ? 'Die Jury stimmt ab. Du hast keine Stimme. Das Ergebnis erscheint automatisch.' :
                'The jury is voting. You sit out this vote. The result appears automatically.'}</p> : <>
                {!voted && <p>{de ? 'Wen willst du abwählen? Wähle eine Person und bestätige.' :
                    'Who should leave? Choose one and confirm.'}</p>}
                <Ballot key={'jury-' + game.phaseEndTime} game={game} id={playerId} action="vote" saved={voted} />
            </>}
            <p className="text-sm text-slate-300">{de ? 'Bei Gleichstand oder ohne Stimmen bleiben beide.' :
                'Both stay if the jury ties or nobody votes.'}</p>
            {!discussion && <p className="text-sm tabular-nums">{de ? 'Stimmen der Jury' : 'Jury votes'} · {submitted} / {jury.length}</p>}
        </Card>;
    }
    const accused = game.accusedPlayerId && game.players[game.accusedPlayerId];
    const speakerId = game.nightActions.recap?.speakerId;
    if (discussion > 0 && !voted) {
        const order = alive.map(p => p.id).sort();
        const first = speakerId && game.players[speakerId]?.isAlive ? game.players[speakerId] :
            accused && accused.isAlive ? accused : game.players[order[Math.max(0, game.dayCount - 1) % order.length]];
        return <Card className="p-4 space-y-4 border-amber-300/25">
            <Recap game={game} id={playerId} />
            <h2 className="text-xl font-bold text-amber-200 [overflow-wrap:anywhere]">
                <span translate="no">{first.name}</span>{de ? ' spricht zuerst' : ' speaks first'}
            </h2>
            {accused && accused.isAlive && <p>{de ? 'Das Los hat entschieden. Die Rolle bleibt geheim.' :
                'The draw was random. Their role is still secret.'}</p>}
            <p className="eyebrow">{first.id === playerId ? (de ? 'Du bist dran' : 'Your turn') : (de ? 'Hör zu, dann antworte' : 'Listen, then respond')}</p>
            <p>{first.id !== playerId ? (de ? 'Was überzeugt dich? Bei welcher Aussage willst du nachhaken?' : 'What sounds convincing? Which claim would you challenge?') :
                speakerId ? (de ? 'Wer würde dich zuerst reden lassen? Sag warum und lass die Person antworten.' :
                'Who would put you in the spotlight? Say why, then let them respond.') :
                accused && accused.isAlive ? (de ? 'Verteidige dich in einem Satz. Wer glaubt dir und wer zweifelt?' :
                    'Defend yourself in one sentence. Who believes you? Who has doubts?') :
                (de ? 'Schaut euch an. Wen verdächtigst du und warum? Lass die Person antworten.' :
                    'Look up. Who do you suspect and why? Let them respond.')}</p>
            <p className="text-sm text-slate-200 tabular-nums">{de ? 'Die Abstimmung öffnet automatisch in ' :
                'Voting opens automatically in '}{discussion} s.</p>
            {rule}
        </Card>;
    }
    return <Card className="p-4 space-y-4 border-amber-300/25">
        <Recap game={game} id={playerId} />
        <h2 className="text-xl font-bold text-amber-200">{voted ? (de ? 'Stimme abgegeben' : 'Vote recorded') :
            (de ? 'Wen verdächtigt ihr?' : 'Who do you suspect?')}</h2>
        {!voted && <>
            {game.mode === 'ONE_SHOT_SEER' && <p>{de ? 'Abstimmung' : 'Vote'} {game.dayCount}/3 · {de ? 'Der Wolf gewinnt nach drei Abstimmungen oder unter den letzten zwei.' : 'The wolf wins by surviving three votes or reaching the final two.'}</p>}
            {game.mode === 'SURVIVAL_SPRINT' && <p>{de ? 'Alle Stimmen zählen. Unter den letzten zwei gewinnt der Wolf.' : 'Every vote counts. The wolf wins if they reach the final two.'}</p>}
            <p>{de ? 'Wähle geheim einen Namen und bestätige.' :
                'Pick a name privately, then confirm.'}</p>
            <p className="text-sm text-slate-300">{de ? 'Wer die meisten Stimmen hat, scheidet aus.' :
                'The player with the most votes is out.'}{!canDefend && (de ? ' Bei Gleichstand bleiben alle.' : ' A tie keeps everyone in.')}</p>
            {rule}
        </>}
        <Ballot key={game.phaseEndTime} game={game} id={playerId} action="vote" saved={voted} />
        <div className="text-sm text-slate-200">
            {translations[language].day.votesSubmitted} · {count} / {alive.length}
            <div className="mt-2 h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-300" style={{ width: `${100 * count / alive.length}%` }} /></div>
        </div>
    </Card>;
}
