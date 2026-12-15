import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ArrowLeft, Copy, Crown, Share2, UserMinus, Users } from 'lucide-react';
import { createGame, joinGame, removeLobbyPlayer, startGame } from '../lib/gameService';
import { useGameStore } from '../store/gameStore';
import { useLanguageStore } from '../store/languageStore';
import { modes } from '../i18n/modes';
import { translations } from '../i18n/translations';
import type { GameState, GameMode, Player } from '../types';

import { LanguageToggle } from '../components/ui/LanguageToggle';
import { changeMode } from '../lib/changeMode';
import { AVATARS } from '../lib/avatars';

function Home() {
    const navigate = useNavigate();
    const de = useLanguageStore(s => s.language === 'de');
    return <Button variant="ghost" className="self-start flex gap-2 items-center px-1" onClick={() => navigate('/')}>
        <ArrowLeft size={18} />{de ? 'Startseite' : 'Home'}
    </Button>;
}

export function Lobby({ isHost }: { isHost: boolean }) {
    const navigate = useNavigate();
    const location = useLocation();
    const { playerId, setPlayerId, setSessionData, playerName, playerAvatar, roomCode } = useGameStore();
    const { language } = useLanguageStore();
    const de = language === 'de';
    const t = translations[language].lobby;
    const [name, setName] = useState(playerName || '');
    const [avatar, setAvatar] = useState(isHost ? playerAvatar || AVATARS[0] : '');
    const invitation = (location.state?.code || new URLSearchParams(location.search).get('code') || '').toUpperCase();
    const validInvitation = /^[A-HJ-NP-Z]{4}$/.test(invitation);
    const [code, setCode] = useState<string>(validInvitation ? invitation : '');
    const [editing, setEditing] = useState(!validInvitation);
    const [picking, setPicking] = useState(false);
    const [mode, setMode] = useState<GameMode>('CLASSIC');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const choices = modes(language);
    const resume = !isHost && roomCode === code && !!playerId && !location.state?.code;

    async function enter() {
        if (busy) return;
        if (resume) return navigate('/game/' + code, { replace: true });
        if (!isHost && !/^[A-HJ-NP-Z]{4}$/.test(code)) {
            setError(de ? 'Der Code hat vier Buchstaben ohne I und O.' : 'Use four letters. Room codes never contain I or O.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const id = playerId || 'player_' + crypto.getRandomValues(new Uint32Array(4)).join('_');
            if (!playerId) setPlayerId(id);
            const room = isHost ? await createGame(id, name.trim(), avatar, mode) : code;
            if (!isHost) await joinGame(room, id, name.trim(), avatar);
            setSessionData({ roomCode: room, playerName: name.trim(), playerAvatar: avatar, isHost });
            navigate('/game/' + room, { replace: true });
        } catch (e) {
            const errors: Record<string, string> = {
                'Game not found': de ? 'Raum nicht gefunden. Prüfe den Code.' : 'Room not found. Check the code.',
                'Game already started': de ? 'Das Spiel läuft. Kehre mit dem Browser zurück, mit dem du beigetreten bist.' : 'Game in progress. Rejoin using your original browser.',
                'Name taken': de ? 'Name vergeben. Nutze deinen ursprünglichen Browser oder wähle einen anderen Namen.' : 'Name taken. Use your original browser or choose another name.',
                'Room full': de ? 'Der Raum ist voll (20 Personen).' : 'Room full (20 players).',
            };
            if (e instanceof Error && e.message === 'Game not found') setEditing(true);
            setError(errors[e instanceof Error ? e.message : ''] || (de ? 'Verbindung fehlgeschlagen. Prüfe dein Netz und versuche es erneut.' : 'Connection failed. Check your network and try again.'));
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-col gap-5 max-w-md mx-auto w-full">
            <Home />
            <LanguageToggle />
            <header className="space-y-2">
                <p className="eyebrow">{isHost ? (de ? 'Du bist Host' : 'You’re hosting') : (de ? 'Einladung' : 'Invitation')}</p>
                <h1 className="text-3xl font-bold">{isHost ? (de ? 'Raum erstellen' : 'Create a room') : t.joinGame}</h1>
                <p className="text-slate-200 text-sm">{isHost
                    ? (de ? 'Du spielst mit. Teile gleich den Code und starte, wenn alle da sind.' : 'You play too. Share the code on the next screen and start when everyone is here.')
                    : resume ? (de ? 'Dein Platz ist gespeichert.' : 'Your seat is saved.')
                    : (de ? 'Nutze einen Namen, den die anderen erkennen.' : 'Use a name your friends will recognise.')}</p>
            </header>
            <Card className="p-5">
                <form className="space-y-5" onSubmit={event => { event.preventDefault(); void enter(); }}>
                    {!isHost && (editing ? <Input id="room-code" label={de ? 'Raumcode' : t.roomCode} placeholder="ABCD" value={code}
                        className="tracking-widest font-mono text-xl" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                        onChange={event => { setError(''); setCode(event.target.value.toUpperCase().replace(/\s/g, '').slice(0, 4)); }} />
                        : <div className="flex justify-between items-center border-b border-white/15 pb-3">
                            <div>
                                <div className="eyebrow">{de ? 'Raumcode' : t.roomCode}</div>
                                <strong translate="no" className="text-2xl tracking-widest font-mono">{code}</strong>
                            </div>
                            <Button type="button" variant="ghost" onClick={() => setEditing(true)}>{de ? 'Ändern' : 'Edit'}</Button>
                        </div>)}
                    {resume ? <p className="break-words">{playerAvatar} <span translate="no">{playerName}</span></p> : <div>
                        <div className="flex items-end gap-3">
                            <Button type="button" variant="secondary" aria-expanded={picking}
                                aria-label={de ? 'Avatar auswählen' : 'Choose avatar'} onClick={() => setPicking(!picking)}
                                className="h-[50px] w-[50px] p-0 shrink-0 text-2xl">{avatar || '🎲'}</Button>
                            <Input id="player-name" label={t.enterName} placeholder={de ? 'z. B. Alex' : 'e.g. Alex'}
                                autoComplete="nickname" value={name} maxLength={24} onChange={event => { setError(''); setName(event.target.value); }} />
                        </div>
                        {picking && <div className="grid grid-cols-5 gap-1 mt-2">
                            {AVATARS.map(item => <button key={item} type="button" aria-pressed={avatar === item}
                                onClick={() => { setAvatar(item); setPicking(false); }}
                                className="rounded-lg min-h-11 bg-white/5 text-xl aria-pressed:ring-2 ring-amber-300">{item}</button>)}
                        </div>}
                    </div>}
                    {isHost && <div className="space-y-2">
                        <label htmlFor="mode" className="text-sm font-medium text-slate-200">{de ? 'Spielmodus' : 'Game mode'}</label>
                        <select id="mode" value={mode} onChange={event => setMode(event.target.value as GameMode)}
                            className="w-full bg-slate-950/60 rounded-xl p-3 font-semibold border border-white/25">
                            {Object.entries(choices).map(([id, [title]]) => <option className="bg-slate-900" key={id} value={id}>{title}</option>)}
                        </select>
                        <p className="text-sm text-slate-200 leading-relaxed">{choices[mode][1]}</p>
                    </div>}
                    {error && <p role="alert" className="text-rose-200">{error}</p>}
                    <Button type="submit" className="w-full" disabled={busy || (!resume && !name.trim()) || (!isHost && code.length !== 4)}>
                        {busy ? t.loading : resume ? translations[language].landing.rejoinGame : isHost ? t.openLobby : t.join}
                    </Button>
                </form>
            </Card>
        </div>
    );
}

export function WaitingRoom({ game }: { game: GameState }) {
    const { playerId } = useGameStore();
    const { language } = useLanguageStore();
    const t = translations[language].lobby;
    const de = language === 'de';
    const host = playerId === game.hostId;
    const players = Object.values(game.players);
    const navigate = useNavigate();
    const choices = modes(language, players.length);
    const [title, rules] = choices[game.mode];
    const [draft, setDraft] = useState<GameMode | null>(null);
    const [savingMode, setSavingMode] = useState(false);
    const [modeSeen, setModeSeen] = useState(game.mode);
    const [modeChanged, setModeChanged] = useState(false);
    useEffect(() => {
        if (game.mode !== modeSeen) {
            setModeSeen(game.mode);
            setModeChanged(true);
            setSavingMode(false);
            setDraft(null);
        }
    }, [game.mode, modeSeen]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [remove, setRemove] = useState<{ player: Player; lobby: GameState } | null>(null);
    const [feedback, setFeedback] = useState('');
    const [fallback, setFallback] = useState(false);
    const link = new URL('/join?code=' + game.id, window.location.origin).href;
    const needed = Math.max(0, 4 - players.length);
    const hostName = game.players[game.hostId]?.name;

    async function share(asLink: boolean) {
        setFeedback('');
        setFallback(false);
        if (asLink && navigator.share) {
            try {
                await navigator.share({ title: 'WolfGang', url: link });
                return;
            } catch (reason) {
                if (reason instanceof Error && reason.name === 'AbortError') return;
            }
        }
        try {
            await navigator.clipboard.writeText(asLink ? link : game.id);
            setFeedback(asLink ? (de ? 'Link kopiert' : 'Link copied') : (de ? 'Code kopiert' : 'Code copied'));
        } catch {
            if (asLink) setFallback(true);
            else setFeedback(de ? 'Zum Kopieren den Code gedrückt halten.' : 'Press and hold the code to copy it.');
        }
    }

    async function applyMode() {
        if (!host || !draft || busy || savingMode || draft === game.mode) return;
        setSavingMode(true);
        setError('');
        try {
            // The listener owns the selected mode. A write can finish before
            // this screen receives the new snapshot, so keep the editor locked.
            await changeMode(game, playerId, draft);
        } catch {
            setSavingMode(false);
            setError(de ? 'Modus nicht geändert. Prüfe die Lobby und versuche es erneut.' : 'Mode unchanged. Check the lobby and try again.');
        }
    }

    async function act(target?: NonNullable<typeof remove>) {
        if (!host || busy || draft || savingMode) return;
        setBusy(true);
        setRemove(null);
        setError('');
        try {
            if (target) await removeLobbyPlayer(target.lobby, playerId, target.player.id);
            else await startGame(game, game.hostId);
        } catch (reason) {
            setError(reason instanceof Error && reason.message === 'Lobby changed'
                ? (de ? 'Modus oder Besetzung geändert. Prüfe die Lobby und versuche es erneut.' : 'The mode or players changed. Check the lobby and try again.')
                : (de ? 'Änderung fehlgeschlagen. Versuche es erneut.' : 'Could not update the room. Try again.'));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-col gap-3 max-w-md mx-auto w-full">
            <Home />
            <LanguageToggle />
            <Card className="text-center p-4">
                <h1 className="eyebrow break-words">{host ? (de ? 'Teile den Raumcode' : 'Share your room code')
                    : (de ? 'Du bist dabei, ' : 'You’re in, ')}{!host && <span translate="no">{playerId && game.players[playerId]?.name}</span>}</h1>
                <p className="font-mono font-bold text-5xl tracking-[0.2em] pl-[0.2em] select-all my-2" translate="no">{game.id}</p>
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" size="sm" className="inline-flex items-center justify-center gap-1 px-1" onClick={() => share(false)}>
                        <Copy size={15} aria-hidden />{de ? 'Code kopieren' : 'Copy code'}
                    </Button>
                    <Button variant="secondary" size="sm" className="inline-flex items-center justify-center gap-1 px-1" onClick={() => share(true)}>
                        <Share2 size={15} aria-hidden />{de ? 'Link teilen' : 'Share link'}
                    </Button>
                </div>
                <p role="status" className="text-sm text-amber-200 empty:hidden mt-2">{feedback}</p>
                {fallback && <div className="mt-2"><Input label={de ? 'Link zum Kopieren' : 'Copy this invitation link'} readOnly value={link}
                    onFocus={event => event.target.select()} /></div>}
            </Card>
            <Card className="p-4 space-y-3">
                <div className="flex justify-between gap-2 items-center">
                    <h2 className="text-lg font-bold min-w-0 break-words">{title}</h2>
                    {host && !draft && <Button variant="ghost" size="sm" className="text-amber-200 px-1 ml-auto" disabled={busy}
                        onClick={() => { setError(''); setDraft(game.mode); }}>
                        {de ? 'Modus ändern' : 'Change mode'}
                    </Button>}
                    <span className="flex gap-1 items-center text-amber-200 shrink-0" aria-label={t.players}>
                        <Users size={17} aria-hidden />{players.length}
                    </span>
                </div>
                <div role="status" aria-atomic="true" className="space-y-2">
                    {modeChanged && !host && <p className="text-amber-200 font-semibold text-sm">
                        {de ? 'Host hat den Modus geändert · ' : 'Host changed the mode to '}{title}
                    </p>}
                    {!draft && <p className="text-sm text-slate-200">{rules}</p>}
                </div>
                {draft && host && <div className="space-y-3">
                    <label className="text-sm text-slate-200" htmlFor="lobby-mode">{de ? 'Modus für diese Runde' : 'Mode for this round'}</label>
                    <select id="lobby-mode" disabled={savingMode} value={draft} onChange={event => setDraft(event.target.value as GameMode)}
                        className="w-full bg-slate-950/60 rounded-xl p-3 font-semibold border border-white/25">
                        {Object.entries(choices).map(([id, [label]]) => <option key={id} className="bg-slate-900" value={id}>{label}</option>)}
                    </select>
                    <p className="text-sm text-slate-200">{choices[draft][1]}</p>
                    <div className="flex items-center justify-between gap-2">
                        <Button variant="ghost" size="sm" disabled={savingMode} onClick={() => { setError(''); setDraft(null); }}>
                            {de ? 'Abbrechen' : 'Cancel'}
                        </Button>
                        <Button size="sm" disabled={draft === game.mode || savingMode} onClick={applyMode}>
                            {savingMode ? (de ? 'Wird geändert…' : 'Updating…') : de ? 'Modus übernehmen' : 'Apply mode'}
                        </Button>
                    </div>
                    {error && <p role="alert" className="text-rose-200">{error}</p>}
                </div>}
                <ul className="divide-y divide-white/10 border-y border-white/10">
                    {players.map(p => <li key={p.id} className="flex items-center gap-2 min-h-11">
                        <span className="text-xl">{p.avatar}</span>
                        <span className="break-all" translate="no">{p.name}</span>
                        {p.id === playerId && <span className="text-xs text-emerald-200">{de ? 'Du' : 'You'}</span>}
                        {p.id === game.hostId && <span className="ml-auto flex items-center gap-1 text-sm text-amber-200"><Crown size={15} aria-hidden />Host</span>}
                        {host && p.id !== playerId && <Button variant="ghost" className="ml-auto p-0 w-11 shrink-0" disabled={busy || !!draft}
                            aria-label={(de ? 'Entfernen ' : 'Remove ') + p.name} onClick={() => setRemove({ player: p, lobby: game })}><UserMinus size={17} /></Button>}
                    </li>)}
                </ul>
                <p role="status" className="text-center text-sm text-amber-100 break-words">
                    {needed ? (de ? `Noch ${needed} bis zur Mindestzahl von 4.` : `${needed} more needed. Start with at least 4.`)
                        : host ? (de ? 'Alle da? Entferne vor dem Start, wer fehlt.' : 'Check the list. Remove anyone who left before you start.')
                        : (de ? `${hostName} startet, sobald alle da sind.` : `${hostName} will start when everyone is here.`)}
                </p>
                {host && <Button disabled={busy || needed > 0 || !!draft} className="w-full" onClick={() => act()}>
                    {busy ? t.loading : t.startGame}
                </Button>}
                {error && !draft && <p role="alert" className="text-rose-200">{error}</p>}
            </Card>
            {!host && <details className="text-center text-sm">
                <summary className="py-3 cursor-pointer text-slate-200">{de ? 'Host nicht mehr da?' : 'Host missing?'}</summary>
                <p className="text-slate-200 break-words">{de
                    ? `${hostName} kann im selben Browser über die Startseite zurückkehren. Falls jemand anderes übernimmt, braucht ihr alle einen neuen Code.`
                    : `${hostName} can rejoin from Home in the same browser. If someone else takes over, everyone needs a new room code.`}</p>
                <Button variant="secondary" className="mt-3" onClick={() => navigate('/create')}>{de ? 'Neuen Raum erstellen' : 'Create another room'}</Button>
            </details>}
            <p className="text-center text-sm text-slate-300">{de ? 'Verbindung weg? Öffne die Startseite im selben Browser.' : 'Disconnected? Rejoin from Home in the same browser.'}</p>
            <ConfirmDialog isOpen={!!remove} title={de ? 'Platz freigeben?' : 'Free this seat?'}
                message={de ? `${remove?.player.name} muss vor dem Start erneut beitreten.` : `${remove?.player.name} will need to join again before the game starts.`}
                confirmLabel={de ? 'Entfernen' : 'Remove'} cancelLabel={t.back} onCancel={() => setRemove(null)}
                onConfirm={() => remove && act(remove)} variant="danger" />
        </div>
    );
}
