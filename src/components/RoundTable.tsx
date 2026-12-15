import { useEffect, useState } from 'react';
import { Recap } from './game/Ballot';
import { Trophy } from 'lucide-react';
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
}

export function RoundTable({ game, player, reveal, seen }: TableProps) {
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

    return <Card className="text-center space-y-4">
        {over ? <>
            <Trophy aria-hidden className="mx-auto w-12 h-12 text-amber-300" />
            <h1 className="text-2xl font-bold">{wolves ? t.game.wolvesWin : t.game.villagersWin}</h1>
            <p className="text-lg">{player.avatar} {player.name} · {t.roles[player.role]}<br />
                {won ? (de ? 'Dein Team hat gewonnen!' : 'Your team won!') : (de ? 'Dein Team hat verloren.' : 'Your team lost.')}
            </p>
            <p className="text-slate-300">{!wolves ? t.game.villageEliminatedThreats
                : game.mode === 'ONE_SHOT_SEER' && game.dayCount >= 3 ? t.game.wolfSurvived3Days
                : sprint ? t.game.wolfSurvivedFinale : t.game.wolvesGainedUpperHand}</p>
            <Recap game={game} id={player.id} />
            {game.hostId === player.id
                ? <Button className="w-full" disabled={busy} onClick={() => act('rematch')}>{de ? 'Mit dieser Gruppe zurück zur Lobby' : 'Bring everyone back to the lobby'}</Button>
                : <p>{de ? 'Bleib hier. ' + host?.name + ' kann die Lobby wieder öffnen. Erstelle nur einen neuen Raum, wenn der Host weg ist.' : 'Stay here. ' + host?.name + ' can reopen the lobby for everyone. Only create a new room if your host has left.'}</p>}
            {game.hostId !== player.id && <Button variant="secondary" className="w-full" onClick={() => navigate('/create')}>{de ? 'Neuen Raum erstellen' : 'Create another room'}</Button>}
            <Button className="w-full" variant="ghost" onClick={() => navigate('/')}>{de ? 'Zur Startseite' : 'Back to home'}</Button>
        </> : <>
            <h1 className="text-2xl font-bold">{sprint ? (de ? 'Auch deine Rolle bleibt geheim' : 'Even your own role is hidden') : (de ? 'Nur für dich' : 'For your eyes only')}</h1>
            <p>{sprint ? (de ? 'Ihr beginnt mit einer Abstimmung am Tag.' : 'Start by voting in daylight.') : (de ? 'Halte dein Handy so, dass nur du den Bildschirm siehst.' : 'Keep your screen out of sight of the group.')}</p>
            {!sprint && <Button variant={seen || ready[player.id] ? 'secondary' : 'primary'} className="w-full" onClick={reveal}>{de ? 'Meine Rolle ansehen' : 'See my role'}</Button>}
            {(sprint || seen) && !ready[player.id] && <Button disabled={busy} className="w-full" onClick={() => act('ready')}>{de ? 'Ich bin bereit' : 'I’m ready'}</Button>}
            <div role="status" className="space-y-2">
                <p>{players.length - waiting.length} / {players.length} {de ? 'bereit' : 'ready'}</p>
                <progress className="w-full h-2 accent-amber-300" aria-label={de ? 'Bereit' : 'Ready'} max={players.length} value={players.length - waiting.length} />
                <p className="text-sm text-slate-300">{ready[player.id] ? (de ? 'Wir warten auf ' : 'Waiting for ') + waiting.map(p => p.name).join(', ') : (de ? 'Der Timer startet erst, wenn alle bereit sind.' : 'The timer waits for everyone to be ready.')}</p>
            </div>
            {ready[player.id] && <p className="text-sm text-slate-300">
                {de ? 'Wer fehlt, kann im selben Browser über die Startseite zurückkehren.' : 'Missing someone? They can rejoin from Home in the same browser.'}
                {counting && <span className="block mt-2">{de ? 'Frühester Start ohne alle Bestätigungen in ' : 'Option to start without everyone in '}{seconds} s</span>}
            </p>}
            <ConfirmDialog isOpen={confirm} onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); void act('start'); }}
                title={de ? 'Ohne alle starten?' : 'Start before everyone is ready?'}
                message={de ? 'Die Rollen bleiben verteilt. Wer noch fehlt, kann den ersten Zug verpassen.' : 'Roles stay assigned. Missing players may miss their first turn.'}
                confirmLabel={de ? 'Jetzt starten' : 'Start now'} cancelLabel={de ? 'Warten' : 'Keep waiting'} />
            {ready[player.id] && !counting && <Button disabled={busy} variant="secondary" onClick={() => setConfirm(true)}>{de ? 'Trotz fehlender Bestätigung starten' : 'Start without the remaining confirmations'}</Button>}
        </>}
        {failed && <p role="alert" className="text-rose-200">{de ? 'Nicht gespeichert. Versuche es erneut.' : 'Could not save. Please try again.'}</p>}
        {over && <section>
            <h2 className="mb-2">{t.game.rolesReveal}</h2>
            {players.map(p => <div key={p.id} className="flex items-center justify-between gap-3 border-t border-white/10 py-3 text-left">
                <span translate="no">{p.avatar} {p.name}</span>
                <span className={p.role === 'WOLF' ? 'text-rose-300' : 'text-sky-200'}>{t.roles[p.role]}</span>
            </div>)}
        </section>}
    </Card>;
}
