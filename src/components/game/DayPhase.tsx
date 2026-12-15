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
    const accused = game.accusedPlayerId && game.players[game.accusedPlayerId];
    if (discussion > 0 && !voted) {
        const order = alive.map(p => p.id).sort();
        const first = accused && accused.isAlive ? accused : game.players[order[Math.max(0, game.dayCount - 1) % order.length]];
        return <Card className="p-4 space-y-4 border-amber-300/25">
            <Recap game={game} id={playerId} />
            <h2 className="text-xl font-bold text-amber-200 [overflow-wrap:anywhere]">
                <span translate="no">{first.name}</span>{de ? ' spricht zuerst' : ' speaks first'}
            </h2>
            {accused && accused.isAlive && <p>{de ? 'Das Los hat entschieden. Die Rolle bleibt geheim.' :
                'The draw was random. Their role is still secret.'}</p>}
            <p>{de ? 'Schaut euch an. Wen verdächtigst du und warum? Lass die Person antworten.' :
                'Look up. Who do you suspect and why? Let them respond.'}</p>
            <p className="text-sm text-slate-200 tabular-nums">{de ? 'Die Abstimmung öffnet automatisch in ' :
                'Voting opens automatically in '}{discussion} s.</p>
        </Card>;
    }
    return <Card className="p-4 space-y-4 border-amber-300/25">
        <Recap game={game} id={playerId} />
        <h2 className="text-xl font-bold text-amber-200">{voted ? (de ? 'Stimme abgegeben' : 'Vote recorded') :
            (de ? 'Wen verdächtigt ihr?' : 'Who do you suspect?')}</h2>
        {!voted && <>
            {game.mode === 'ONE_SHOT_SEER' && <p>{de ? 'Abstimmung' : 'Vote'} {game.dayCount}/3 · {de ? 'Überlebt der Wolf alle drei, gewinnt er.' : 'The wolf wins by surviving all three.'}</p>}
            {game.mode === 'SURVIVAL_SPRINT' && <p>{de ? 'Alle Stimmen zählen. Unter den letzten zwei gewinnt der Wolf.' : 'Every vote counts. The wolf wins if they reach the final two.'}</p>}
            <p>{de ? 'Ihr könnt weiterreden. Wähle geheim einen Namen und bestätige, sobald du bereit bist.' :
                'Keep talking if you need to. When ready, pick a name privately and confirm.'}</p>
            <p className="text-sm text-slate-300">{de ? 'Die meisten Stimmen entscheiden. Bei Gleichstand bleiben alle.' :
                'The player with the most votes is out. A tie keeps everyone in.'}</p>
        </>}
        <Ballot key={game.phaseEndTime} game={game} id={playerId} action="vote" saved={voted} />
        <div className="text-sm text-slate-200">
            {translations[language].day.votesSubmitted} · {count} / {alive.length}
            <div className="mt-2 h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-300" style={{ width: `${100 * count / alive.length}%` }} /></div>
        </div>
    </Card>;
}
