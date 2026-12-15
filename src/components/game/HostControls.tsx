import { useState, useEffect, useCallback, useRef } from 'react';
import { useGameStore } from '../../store/gameStore';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import { everyoneVoted, play } from '../../lib/phaseService';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Ballot } from './Ballot';
import { useDiscussion } from './useDiscussion';
import type { GameState } from '../../types';

export function HostControls() {
    const { game, playerId } = useGameStore();
    if (!game || !playerId || !game.players[playerId] || !game.phaseEndTime ||
        game.status === 'LOBBY' || game.status === 'GAMEOVER') return null;
    return <PhaseControls key={game.phaseEndTime + (game.nightActions.defense ? '-jury' : '')} game={game} id={playerId} />;
}

function PhaseControls({ game, id }: { game: GameState; id: string }) {
    const { language } = useLanguageStore();
    const t = translations[language];
    const de = language === 'de';
    const [confirm, setConfirm] = useState(false);
    const [failed, setFailed] = useState(false);
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const host = game.hostId === id;
    const discussing = useDiscussion(game) > 0;
    const complete = everyoneVoted(game);
    const advance = useCallback(async () => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setFailed(false);
        setConfirm(false);
        try {
            await play(game, id);
        } catch {
            setFailed(true);
        } finally {
            lock.current = false;
            setBusy(false);
        }
    }, [game, id]);

    // Give the host first turn. If that device sleeps, another seated client
    // can finish the same expired phase. Firestore serializes competing attempts.
    useEffect(() => {
        if (busy) return;
        const fallback = host ? 0 : 1800 + Object.keys(game.players).sort().indexOf(id) * 250;
        const wait = failed ? 6000 : complete ? 1200 + fallback : Math.max(0, game.phaseEndTime - Date.now() + fallback);
        const timeout = window.setTimeout(advance, wait);
        return () => clearTimeout(timeout);
    }, [game, host, id, advance, failed, busy, complete]);

    const hunter = game.status === 'HUNTER_REVENGE';
    const label = game.status === 'DAY' ? (de ? 'Abstimmung beenden' : 'Close voting') : (de ? 'Nacht beenden' : 'End night');
    return <>
        {failed && <div role="alert" className="space-y-2 text-red-200">
            <p>{de ? 'Verbindung prüfen. Wir versuchen es erneut.' : 'Check your connection. Retrying automatically.'}</p>
            <Button onClick={advance}>{de ? 'Jetzt erneut versuchen' : 'Retry now'}</Button>
        </div>}
        {hunter && <Card className="space-y-4">
            <h2 className="font-bold text-xl">{t.game.hunterRevenge}</h2>
            {game.hunterDeath?.hunterId === id ? <>
                <p>{t.game.hunterShoot}</p>
                <Ballot action="revenge" game={game} id={id} />
            </> : <p>{de ? 'Warte auf die Wahl des Jägers. Danach geht es automatisch weiter.' :
                'Wait for the Hunter to choose. The game continues automatically.'}</p>}
        </Card>}
        {host && !hunter && !complete && !discussing && !game.nightActions.defense && <>
            <details className="border-t border-white/10 pt-3 text-sm text-slate-300">
                <summary className="cursor-pointer py-3">{de ? 'Spielleitung' : 'Host options'}</summary>
                <p>{de ? 'Der Wechsel läuft automatisch.' : 'Phases change automatically.'}</p>
                <Button variant="ghost" disabled={busy} className="px-0 text-slate-200" onClick={() => setConfirm(true)}>
                    {busy ? t.game.processing : label}
                </Button>
            </details>
            <ConfirmDialog isOpen={confirm} title={label} message={de ?
                'Wer noch nicht bestätigt hat, verliert diesen Zug. Jetzt für alle beenden?' :
                'Anyone who has not confirmed will miss this turn. End it for everyone?'}
                confirmLabel={label} cancelLabel={t.lobby.back} onConfirm={advance} onCancel={() => setConfirm(false)} variant="danger" />
        </>}
    </>;
}
