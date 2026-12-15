import { useEffect, useState } from 'react';
import { Recap } from './game/Ballot';
import { Journal } from './game/Journal';
import { GhostPrediction } from './game/GhostPrediction';
import { ShieldCheck, Fingerprint, Trophy, Moon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { changeRound } from '../lib/round';
import { translations } from '../i18n/translations';
import { useLanguageStore } from '../store/languageStore';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import type { GameState, Player } from '../types';

interface TableProps {
    game: GameState;
    player: Player;
    reveal: () => void;
    seen: boolean;
    archived?: boolean;
}

export function RoundTable({ game, player, reveal, seen, archived }: TableProps) {
    const navigate = useNavigate();
    const { language } = useLanguageStore();
    const de = language === 'de';
    const t = translations[language];
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [now, setNow] = useState(Date.now);
    const [confirm, setConfirm] = useState(false);
    const { ready = {}, readySince } = game.nightActions;
    const seconds = Math.max(0, Math.ceil(((readySince ?? now) + 90000 - now) / 1000));
    const over = game.status === 'GAMEOVER';
    const sprint = game.mode === 'SURVIVAL_SPRINT';
    const players = Object.values(game.players);
    const waiting = players.filter(p => !ready[p.id]);
    const host = game.players[game.hostId];
    const wolves = game.winner === 'WEREWOLVES';
    const won = wolves === (player.role === 'WOLF');

    const latest = game.nightActions.history?.slice(-1)[0];
    const interested = players.filter(p => game.nightActions.rematch?.[p.id]);
    const joined = !!game.nightActions.rematch?.[player.id];
    const opening = game.nightActions.history?.find(h => h.speakerId);
    const speaker = opening?.speakerId && game.players[opening.speakerId];
    const wolf = players.find(p => p.role === 'WOLF');
    const ballots = latest?.juryTally ?? latest?.tally;
    const finalVote = latest?.phase === 'DAY' && ballots && latest.eliminated[0];
    const numVotes = finalVote ? ballots?.[finalVote] : 0;
    const dayFirst = sprint || game.mode === 'THE_ACCUSED';
    const counting = seconds > 0;
    useEffect(() => {
        if (over || !readySince || !counting) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [over, readySince, counting]);

    async function act(action: Parameters<typeof changeRound>[2]) {
        setBusy(true);
        setFailed(false);
        try { await changeRound(game, player.id, action); }
        catch { setFailed(true); }
        finally { setBusy(false); }
    }

    const remaining = players.filter(p => p.isAlive);
    const pack = remaining.filter(p => p.role === 'WOLF').length;
    const Icon = won ? Trophy : Moon;
    return <Card className={over ? 'space-y-4 p-4 text-left' : 'text-center space-y-4'}>
        {over ? <>
            <header className="space-y-2 border-b border-white/10 pb-4">
                <div className={'flex items-center gap-2 text-sm font-semibold ' + (won ? 'text-amber-200' : 'text-sky-200')}>
                    <Icon aria-hidden size={20} />
                    {won ? (de ? 'Dein Team gewinnt' : 'Your team won') : (de ? 'Dein Team verliert' : 'Your team lost')}
                </div>
                <h1 className="text-2xl font-bold">{wolves ? t.game.wolvesWin : t.game.villagersWin}</h1>
                <p className="text-sm text-slate-300">{player.avatar} <span translate="no">{player.name}</span> · {t.roles[player.role]}</p>
            </header>
            <div className="space-y-2">
                <h2 className="eyebrow">{de ? 'Die Entscheidung' : 'What decided it'}</h2>
                <p>{!wolves ? (de ? 'Kein Wolf ist mehr im Spiel.' : 'No wolves remain.')
                    : game.mode === 'ONE_SHOT_SEER' && game.dayCount >= 3 ? (de ? 'Der Wolf hat drei Abstimmungen überlebt.' : 'The wolf survived three votes.')
                    : sprint ? (de ? 'Der Wolf ist unter den letzten zwei.' : 'The wolf reached the final two.')
                    : (de ? 'Wölfe ' : 'Wolves ') + pack + (de ? ' · Dorf ' : ' · Village ') + (remaining.length - pack) +
                        (de ? '. Mindestens so viele Wölfe wie Dorfbewohner sind übrig.' : '. Wolves win when they match or outnumber the village.')}</p>
            {finalVote && numVotes ? <p className="rounded-xl bg-white/5 px-3 py-2 text-sm text-amber-100">
                {latest?.juryTally ? (de ? 'Jurywahl' : 'Jury vote') : (de ? 'Letzte Abstimmung' : 'Final vote')} · <strong translate="no">{game.players[finalVote]?.name}</strong> · {numVotes} {de ? (numVotes === 1 ? 'Stimme' : 'Stimmen') : (numVotes === 1 ? 'vote' : 'votes')}
            </p> : <Recap game={game} id={player.id} />}
            {latest?.hunterTargetId && <p className="text-sm text-sky-200">{de ? 'Der Jäger nahm noch eine Person mit' : 'The Hunter also took out'} · {game.players[latest.hunterTargetId]?.name}</p>}
            </div>
            <GhostPrediction game={game} id={player.id} />
            {speaker && wolf && <p className="text-sm text-slate-200">
                {speaker.id === wolf.id
                    ? (de ? wolf.name + ' war der Wolf und wollte selbst zuerst sprechen.' : wolf.name + ' was the wolf and chose to speak first. Did you suspect it?')
                    : (de ? wolf.name + ' war der Wolf. Warum sollte ' + speaker.name + ' zuerst sprechen?' : wolf.name + ' was the wolf. Why pick ' + speaker.name + ' to speak first?')}
            </p>}
            {!archived && <section className="space-y-3 border-t border-white/10 pt-4">
            <h2 className="eyebrow">{de ? 'Noch eine Runde?' : 'Another round?'}</h2>
            {game.hostId === player.id ? <>
                <Button className="w-full" disabled={busy} onClick={() => act('rematch')}>{de ? 'Mit dieser Gruppe zurück zur Lobby' : 'Bring everyone back to the lobby'}</Button>
                <p className="text-sm text-slate-300">{de ? 'Gleicher Code, gleiche Gruppe. Prüfe die Plätze und wähle den Modus vor dem Start.' : 'Same code and seats. Check who’s staying and pick a mode before dealing.'}</p>
            </> : <>
                <Button className="w-full" disabled={busy} variant={joined ? 'secondary' : 'primary'} aria-pressed={joined}
                    onClick={() => act(joined ? 'undoNext' : 'joinNext')}>{joined ? (de ? 'Anfrage zurücknehmen' : 'Withdraw request') : (de ? 'Neue Runde anfragen' : 'Request another round')}</Button>
                <p className="text-sm text-slate-300">{joined
                    ? (de ? 'Angefragt. Nur ' + host?.name + ' kann die Lobby für alle öffnen.' : 'Request sent. Only ' + host?.name + ' can reopen the lobby for everyone.')
                    : (de ? 'Alle sehen deine Anfrage. ' + host?.name + ' startet die nächste Runde.' : 'Everyone sees your request. ' + host?.name + ' starts the next game.')}</p>
            </>}
            {interested.length > 0 && <p role="status" className="text-sm text-emerald-200">
                {de ? 'Noch eine Runde · ' : 'Up for another game · '}{interested.map(p => p.name).join(', ')}
            </p>}
            {game.hostId !== player.id && <details>
                <summary className="cursor-pointer text-sm text-slate-200 py-3">{de ? 'Host fehlt?' : 'Host missing?'}</summary>
                <p className="text-sm text-slate-300 mb-3">{de ? 'Der Host kann im selben Browser zurückkommen. Sonst braucht ihr einen neuen Code.' : 'Your host can rejoin in the same browser. If they’ve left for good, share a new code.'}</p>
                <Button className="w-full" variant="secondary" onClick={() => navigate('/create')}>{de ? 'Neuen Raum erstellen' : 'Create another room'}</Button>
            </details>}
            <Button className="w-full" variant="ghost" onClick={() => navigate('/')}>{de ? 'Zur Startseite' : 'Back to home'}</Button>
            </section>}
        </> : <>
            <div className="mx-auto grid place-items-center rounded-full w-14 h-14 bg-amber-200/10 text-amber-200">
                {ready[player.id] ? <ShieldCheck size={30} /> : <Fingerprint size={32} />}
            </div>
            <p className="eyebrow">{dayFirst ? (de ? 'Zuerst · Diskussion' : 'First · Discussion') : (de ? 'Zuerst · Geheime Nacht' : 'First · Private night')}</p>
            <h1 className="text-2xl font-bold">{ready[player.id] ? (de ? 'Du bist bereit' : 'You’re ready') : sprint ? (de ? 'Auch deine Rolle bleibt geheim' : 'Even your own role is hidden') : (de ? 'Nur für dich' : 'For your eyes only')}</h1>
            {!ready[player.id] && <p>{sprint ? (de ? 'Ihr beginnt mit einer Abstimmung am Tag.' : 'Start by voting in daylight.') : (de ? 'Halte dein Handy so, dass nur du den Bildschirm siehst.' : 'Keep your screen out of sight of the group.')}</p>}
            {!sprint && <Button variant={seen || ready[player.id] ? 'secondary' : 'primary'} className="w-full" onClick={reveal}>{de ? 'Meine Rolle ansehen' : 'See my role'}</Button>}
            {(sprint || seen) && !ready[player.id] && <Button disabled={busy} className="w-full" onClick={() => act('ready')}>{de ? 'Ich bin bereit' : 'I’m ready'}</Button>}
            <div role="status" className="space-y-2 text-left">
                <p>{players.length - waiting.length} / {players.length} {de ? 'bereit' : 'ready'}</p>
                <progress className="w-full h-2 accent-amber-300" aria-label={de ? 'Bereit' : 'Ready'} max={players.length} value={players.length - waiting.length} />
                <p className="text-sm text-slate-300">{ready[player.id] ? (de ? 'Wir warten auf ' : 'Waiting for ') + waiting.map(p => p.name).join(', ') : (de ? 'Der Timer startet erst, wenn alle bereit sind.' : 'The timer waits for everyone to be ready.')}</p>
            </div>
            {ready[player.id] && <p className="text-left text-sm text-slate-300 border-t border-white/10 pt-3">
                {de ? 'Wer fehlt, kann im selben Browser über die Startseite zurückkehren.' : 'Missing someone? They can rejoin from Home in the same browser.'}
                {counting && <span className="block mt-2 text-sky-200 tabular-nums">{de ? 'Frühester Start ohne alle Bestätigungen in ' : 'Option to start without everyone in '}{seconds} s</span>}
            </p>}
            <ConfirmDialog isOpen={confirm} onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); void act('start'); }}
                title={de ? 'Ohne alle starten?' : 'Start before everyone is ready?'}
                message={de ? 'Die Rollen bleiben verteilt. Wer noch fehlt, kann den ersten Zug verpassen.' : 'Roles stay assigned. Missing players may miss their first turn.'}
                confirmLabel={de ? 'Jetzt starten' : 'Start now'} cancelLabel={de ? 'Warten' : 'Keep waiting'} />
            {ready[player.id] && !counting && <Button disabled={busy} variant="secondary" onClick={() => setConfirm(true)}>{de ? 'Trotz fehlender Bestätigung starten' : 'Start without the remaining confirmations'}</Button>}
        </>}
        {failed && <p role="alert" className="text-rose-200">{de ? 'Nicht gespeichert. Versuche es erneut.' : 'Could not save. Please try again.'}</p>}
        {over && <Journal game={game} />}
        {over && <section>
            <h2 className="eyebrow mb-3">{de ? 'Alle Rollen' : 'All roles'}</h2>
            {players.map(p => <div key={p.id} className="flex items-center justify-between gap-3 border-t border-white/10 py-3 text-left">
                <span translate="no">{p.avatar} {p.name}</span>
                <span className={p.role === 'WOLF' ? 'text-rose-300' : 'text-sky-200'}>{t.roles[p.role]}</span>
            </div>)}
        </section>}
    </Card>;
}
