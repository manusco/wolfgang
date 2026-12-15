import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useGameStore } from '../store/gameStore';
import { useRoom } from '../lib/useRoom';
import { WaitingRoom } from './Lobby';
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

    const [seen, setSeen] = useState(false);
    useEffect(() => {
        setSeen(false);
        setShowRoleReveal(false);
    }, [game?.nightActions.readySince, gameId, playerId]);

    useEffect(() => {
        window.scrollTo(0, 0);
        setShowLeaveDialog(false);
        setShowRoleReveal(false);
    }, [game?.status, game?.phaseEndTime]);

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
                {issue === 'outsider' && <Button onClick={() => navigate('/join', { state: { code: gameId } })}>{t.lobby.joinGame}</Button>}
                <Button variant="ghost" onClick={() => navigate('/')}>{de ? 'Zur Startseite' : 'Home'}</Button>
            </Card>
        );
    }

    const currentPlayer = playerId ? game.players[playerId] : null;

    if (game.status === 'LOBBY') return <WaitingRoom game={game} />;

    if (!currentPlayer) return null;
    const de = language === 'de';
    const [modeName, rules] = modes(language)[game.mode];
    const night = game.status === 'NIGHT';
    const over = game.status === 'GAMEOVER';
    const preparing = !over && !game.phaseEndTime && !!game.nightActions.readySince;
    const hidden = game.mode === 'SURVIVAL_SPRINT';
    const reveal = () => setShowRoleReveal(true);

    return (
        <div className="flex flex-col gap-4 max-w-lg mx-auto w-full">
            <header className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-sm text-slate-300">
                    <span>{t.game.room} <strong className="text-white tracking-widest">{game.id}</strong> · {modeName}</span>
                    {!over && <Button variant="ghost" size="sm" onClick={handleLeaveGame} aria-label={t.game.leaveGame}>
                        <LogOut className="w-5 h-5" />
                    </Button>}
                </div>
                {!preparing && !over && <div className="flex items-center justify-between gap-2">
                    <h1 aria-live="polite" className="flex items-center gap-2 text-2xl font-bold">
                        {night ? <Moon className="text-indigo-300" /> : <Sun className="text-amber-300" />}
                        {game.status === 'HUNTER_REVENGE' ? t.roles.HUNTER : night ? t.game.night : t.game.day}
                    </h1>
                    <GameTimer key={game.phaseEndTime} phaseEndTime={game.phaseEndTime} />
                </div>}
                {!over && <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-1 text-sm">
                    <span translate="no">{currentPlayer.avatar} {currentPlayer.name}{game.hostId === playerId && ' · Host'}</span>
                    {hidden ? <span className="py-3">{de ? 'Rolle geheim' : 'Role hidden'}</span> :
                        !preparing && <Button variant="ghost" size="sm" className="flex items-center gap-2 text-white" onClick={reveal}>
                            <Eye size={16} />{de ? 'Meine Rolle' : 'My role'}
                        </Button>}
                </div>}
                {!over && <details className="text-sm text-slate-300">
                    <summary className="cursor-pointer py-2">{de ? 'Ziel und Regeln' : 'Goal and rules'}</summary>
                    <p className="pb-2">{rules}</p>
                </details>}
            </header>

            {preparing || over ? <RoundTable key={game.status} game={game} player={currentPlayer} reveal={reveal} seen={seen} /> : <>
                {night && <NightPhase />}
                {game.status === 'DAY' && <DayPhase />}
                <HostControls />
            </>}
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
                    onContinue={handleRoleRevealContinue}
                />
            )}
        </div>
    );
}
