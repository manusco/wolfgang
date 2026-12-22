import { WolfMark } from '../components/WolfMark';
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useGameStore } from '../store/gameStore';
import { useRoom } from '../lib/useRoom';
import { WaitingRoom } from './Lobby';
import { Journal } from '../components/game/Journal';
import { RoundTable } from '../components/RoundTable';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { NightPhase } from '../components/game/NightPhase';
import { DayPhase } from '../components/game/DayPhase';
import { HostControls } from '../components/game/HostControls';
import { GameTimer } from '../components/game/GameTimer';
import { RoleReveal } from '../components/game/RoleReveal';
import { Moon, Sun, LogOut, Eye } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { useLanguageStore } from '../store/languageStore';
import { modes } from '../i18n/modes';
import { translations } from '../i18n/translations';

export function Game() {
    const { gameId } = useParams();
    const navigate = useNavigate();
    const { playerId } = useGameStore();
    const { game, issue, retry } = useRoom(gameId?.toUpperCase(), playerId);
    const { language } = useLanguageStore();
    const t = translations[language];
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);
    const [showRoleReveal, setShowRoleReveal] = useState(false);

    const [last, setLast] = useState<typeof game>(null);
    useEffect(() => {
        if (game?.status === 'GAMEOVER') setLast(game);
        else if (game && game.status !== 'LOBBY') setLast(null);
    }, [game]);

    const defending = !!game?.nightActions.defense;
    const [seen, setSeen] = useState(false);
    useEffect(() => {
        setSeen(false);
        setShowRoleReveal(false);
    }, [game?.nightActions.readySince, gameId, playerId]);

    useEffect(() => {
        window.scrollTo(0, 0);
        setShowLeaveDialog(false);
        setShowRoleReveal(false);
    }, [game?.status, game?.phaseEndTime, defending]);

    const handleRoleRevealContinue = () => {
        setSeen(true);
        setShowRoleReveal(false);
    };
    const handleLeaveGame = () => {
        setShowLeaveDialog(true);
    };

    const confirmLeave = () => {
        navigate('/', { replace: true });
    };

    if (!game || issue) {
        const de = language === 'de';
        const messages = {
            missing: de ? 'Diesen Raum gibt es nicht mehr. Prüfe den Code.' : 'Room not found. Check the code with your host.',
            outsider: de ? 'Kein Platz auf diesem Gerät gespeichert. Nutze den Browser, mit dem du beigetreten bist.' : 'No seat found on this device. Use the browser you joined with.',
            offline: de ? 'Verbindung unterbrochen. Wir versuchen es automatisch erneut. Dein Platz bleibt erhalten.' : 'Connection interrupted. We’re reconnecting automatically. Your seat is saved.',
            error: de ? 'Keine Verbindung zum Spiel. Dein Platz bleibt gespeichert.' : 'Cannot reach the room. Your saved seat is still here.',
        };
        return (
            <Card className="w-full max-w-md mx-auto my-auto text-center space-y-4">
                <h1 className="text-xl">{t.game.room} {gameId}</h1>
                <p role="status">{issue ? messages[issue] : t.game.loading}</p>
                {issue && <Button onClick={retry}>{t.connection.retry}</Button>}
                {issue === 'outsider' && <>
                    <Button onClick={() => navigate('/recovery')}>{de ? 'Platz im Spiel übertragen' : 'Transfer game seat'}</Button>
                    <Button onClick={() => navigate('/join', { state: { code: gameId } })}>{t.lobby.joinGame}</Button>
                </>}
                <Button variant="ghost" onClick={() => navigate('/')}>{de ? 'Zur Startseite' : 'Home'}</Button>
            </Card>
        );
    }

    const currentPlayer = playerId ? game.players[playerId] : null;

    if (game.status === 'LOBBY') return <div className="w-full space-y-3">
        {last && last.id === game.id && playerId && last.players[playerId] &&
            <details className="max-w-md mx-auto rounded-xl bg-slate-950/75">
                <summary className="cursor-pointer p-3 text-sm text-amber-200">{language === 'de' ? 'Letztes Ergebnis ansehen' : 'Review last result'}</summary>
                <RoundTable game={last} player={last.players[playerId]} archived reveal={() => {}} seen />
            </details>}
        <WaitingRoom game={game} />
    </div>;

    if (!currentPlayer) return null;
    const de = language === 'de';
    const [modeName, rules] = modes(language, Object.keys(game.players).length)[game.mode];
    const night = game.status === 'NIGHT';
    const over = game.status === 'GAMEOVER';
    const preparing = !over && !game.phaseEndTime && !!game.nightActions.readySince;
    const hidden = game.mode === 'SURVIVAL_SPRINT';
    const reveal = () => setShowRoleReveal(true);
    const dayFirst = game.mode === 'SURVIVAL_SPRINT' || game.mode === 'THE_ACCUSED';
    const turn = Math.max(1, game.dayCount + (night && !dayFirst ? 1 : 0));
    const survivors = Object.values(game.players).filter(p => p.isAlive).length;
    const hunter = game.status === 'HUNTER_REVENGE';
    const active = !preparing && !over;
    return (
        <div className="flex flex-col gap-3 max-w-lg mx-auto w-full">
            <header className="contents">
                <div className="flex items-center justify-between gap-2 text-sm text-slate-200">
                    <div className="flex items-center gap-2">
                        <WolfMark compact />
                        <strong translate="no" className="text-white tracking-widest">{game.id}</strong>
                        <span className="text-slate-400" aria-hidden>·</span>{modeName}
                    </div>
                    {!over && <Button variant="ghost" size="sm" onClick={handleLeaveGame} aria-label={t.game.leaveGame}>
                        <LogOut className="w-5 h-5" />
                    </Button>}
                </div>
                {active && <div className="sticky top-0 z-10 rounded-xl bg-slate-950/90 p-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                        <div className={'rounded-full p-2.5 ' + (night ? 'bg-sky-300/10 text-sky-200' : 'bg-amber-200/10 text-amber-200')}>
                            {night ? <Moon /> : <Sun />}
                        </div>
                        <div>
                            <h1 aria-live="polite" className="text-2xl font-bold leading-tight">
                                {hunter ? t.roles.HUNTER : night ? t.game.night : t.game.day}
                            </h1>
                            <p className="text-xs text-slate-300">{de ? 'Runde' : 'Round'} {turn} · {survivors} {de ? 'im Spiel' : 'alive'}</p>
                        </div>
                    </div>
                    <GameTimer key={game.phaseEndTime} phaseEndTime={game.phaseEndTime} className="bg-black/25 rounded-xl p-2" />
                </div>}
                {!over && <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/45 px-3 min-h-11 text-sm">
                    <span translate="no">{currentPlayer.avatar} {currentPlayer.name}{game.hostId === playerId && ' · Host'}</span>
                    {hidden ? <span className="py-3">{de ? 'Rolle geheim' : 'Role hidden'}</span> :
                        active && <Button variant="ghost" size="sm" className="flex shrink-0 items-center gap-2 text-amber-200 px-1" onClick={reveal}>
                            <Eye size={16} />{de ? 'Meine Rolle' : 'My role'}
                        </Button>}
                </div>}
            </header>
            <div className="phase-content grid gap-3" key={game.status + game.phaseEndTime + defending}>
                {preparing || over ? <RoundTable game={game} player={currentPlayer} reveal={reveal} seen={seen} /> : <>
                    {night && <NightPhase />}
                    {game.status === 'DAY' && <DayPhase />}
                    {hunter && <HostControls />}
                    <Journal game={game} />
                </>}
                {!over && <details className="text-sm text-slate-200 px-4 bg-slate-950/50 rounded-xl">
                    <summary className="cursor-pointer py-3 font-semibold">{de ? 'Ziel und Regeln' : 'Goal and rules'}</summary>
                    <p className="pb-3">{rules}</p>
                    {game.mode !== 'ONE_SHOT_SEER' && game.mode !== 'SURVIVAL_SPRINT' &&
                        <p className="pb-3">{t.landing.howToPlay.victory.description}</p>}
                    <p className="pb-4">{t.landing.howToPlay.day.description}</p>
                </details>}
                {active && !hunter && <HostControls />}
            </div>
            <ConfirmDialog
                isOpen={showLeaveDialog}
                title={t.game.confirmLeaveGame}
                message={language === 'de' ? 'Das Spiel läuft weiter. Du kannst auf diesem Gerät über die Startseite zurückkehren.' : 'Play continues. Return from the home screen in this browser to keep your seat.'}
                confirmLabel={t.game.leaveGame}
                cancelLabel={t.lobby.back}
                onConfirm={confirmLeave}
                onCancel={() => setShowLeaveDialog(false)}
                variant="danger"
            />

            {showRoleReveal && !over && !hidden && currentPlayer && (
                <RoleReveal initiallyRevealed
                    role={currentPlayer.role}
                    avatar={currentPlayer.avatar}
                    teammates={
                        currentPlayer.role === 'WOLF'
                            ? Object.values(game.players)
                                .filter(p => p.role === 'WOLF' && p.id !== playerId)
                                .map(p => ({ id: p.id, name: p.name, avatar: p.avatar }))
                            : undefined
                    }
                    onDismiss={() => setShowRoleReveal(false)}
                    onContinue={handleRoleRevealContinue}
                />
            )}
        </div>
    );
}
