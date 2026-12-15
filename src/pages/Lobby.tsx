import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ArrowLeft, Copy, UserMinus } from 'lucide-react';
import { createGame, joinGame, removeLobbyPlayer, startGame } from '../lib/gameService';
import { useGameStore } from '../store/gameStore';
import { useLanguageStore } from '../store/languageStore';
import { modes } from '../i18n/modes';
import { translations } from '../i18n/translations';
import type { GameState, GameMode, Player } from '../types';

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
    const [code, setCode] = useState<string>(location.state?.code?.toUpperCase() || '');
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
            setError(errors[e instanceof Error ? e.message : ''] || (de ? 'Verbindung fehlgeschlagen. Prüfe dein Netz und versuche es erneut.' : 'Connection failed. Check your network and try again.'));
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-col gap-4 max-w-md mx-auto w-full">
            <Home />
            <h1 className="text-2xl font-bold">{isHost ? t.createGame : t.joinGame}</h1>
            <p className="text-sm text-slate-300">{isHost
                ? (de ? 'Du spielst mit. Teile gleich den Code und starte, wenn alle da sind.' : 'You play too. Share the code on the next screen and start when everyone is here.')
                : (de ? 'Den Code findest du auf dem Handy des Hosts.' : 'Find the code on the host’s phone.')}</p>
            <Card>
                <form className="space-y-5" onSubmit={event => { event.preventDefault(); void enter(); }}>
                    {!isHost && <Input label={t.roomCode} aria-label={t.roomCode} placeholder="ABCD" value={code}
                        className="tracking-widest font-mono text-xl" autoComplete="off" autoCapitalize="characters"
                        onChange={event => setCode(event.target.value.toUpperCase().replace(/\s/g, '').slice(0, 4))} />}
                    {!resume && <>
                        <Input label={t.enterName} aria-label={t.enterName} placeholder={de ? 'z. B. Alex' : 'e.g. Alex'}
                            autoComplete="nickname" value={name} maxLength={24} onChange={event => setName(event.target.value)} />
                        <details>
                            <summary className="cursor-pointer py-3 text-slate-200">{avatar || (de ? 'Automatisch' : 'Auto')} · {t.selectAvatar}</summary>
                            <div className="grid grid-cols-4 gap-2">
                                {AVATARS.map(item => <button key={item} type="button" aria-pressed={avatar === item}
                                    onClick={() => setAvatar(item)} className="rounded-lg min-h-12 bg-white/5 text-xl aria-pressed:ring-2 ring-violet-300">{item}</button>)}
                            </div>
                        </details>
                    </>}
                    {isHost && <div className="rounded-xl border border-violet-300/30 bg-violet-900/20 p-4 space-y-2">
                        <label htmlFor="mode" className="text-sm text-slate-300">{de ? 'Spielmodus' : 'Game mode'}</label>
                        <select id="mode" value={mode} onChange={event => setMode(event.target.value as GameMode)}
                            className="w-full bg-slate-900 rounded-lg p-3 font-semibold border border-white/20">
                            {Object.entries(choices).map(([id, [title]]) => <option key={id} value={id}>{title}</option>)}
                        </select>
                        <p className="text-sm text-slate-200 leading-relaxed">{choices[mode][1]}</p>
                    </div>}
                    {error && <p role="alert" className="text-red-200">{error}</p>}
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
    const [title, rules] = modes(language)[game.mode];
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [copy, setCopy] = useState('');
    const [remove, setRemove] = useState<Player | null>(null);

    async function act(target?: Player) {
        if (!host || busy) return;
        setBusy(true);
        setRemove(null);
        setError('');
        try {
            if (target) await removeLobbyPlayer(game.id, game.hostId, target.id);
            else await startGame(game.id, game.hostId);
        } catch {
            setError(de ? 'Änderung fehlgeschlagen. Versuche es erneut.' : 'Could not update the room. Try again.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-col gap-4 max-w-md mx-auto w-full">
            <Home />
            <Card className="text-center space-y-3">
                <h1 className="text-slate-300">{host ? (de ? 'Teile diesen Code' : 'Share this code') : t.roomCode}</h1>
                <p className="font-mono font-bold text-4xl tracking-widest select-all" translate="no">{game.id}</p>
                <Button variant="secondary" className="inline-flex items-center gap-2" onClick={async () => {
                    try { await navigator.clipboard.writeText(game.id); setCopy(t.copied); }
                    catch { setCopy(de ? 'Code gedrückt halten' : 'Hold the code to copy'); }
                }}><Copy size={16} />{copy || t.copyCode}</Button>
                <h2 className="text-lg font-bold pt-3 border-t border-white/10">{title}</h2>
                <p className="text-sm text-slate-300">{rules}</p>
            </Card>
            <Card className="space-y-3">
                <h2 className="font-bold">{t.players} · {players.length}/20</h2>
                <div role="status" className="text-slate-200 text-sm">
                    {players.length < 4 ? t.minPlayersRequired : host
                        ? (de ? 'Alle da? Starte die Rollenverteilung.' : 'Everyone here? Start to deal roles.')
                        : t.waitingForHost}
                </div>
                {host && <Button disabled={busy || players.length < 4} className="w-full" onClick={() => act()}>
                    {busy ? t.loading : t.startGame}
                </Button>}
                {error && <p role="alert" className="text-red-200">{error}</p>}
                <ul className="divide-y divide-white/10">
                    {players.map(p => <li key={p.id} className="flex items-center gap-2 py-2 min-h-12">
                        <span className="text-xl">{p.avatar}</span>
                        <span className="break-all" translate="no">{p.name}</span>
                        {p.id === playerId && <span className="text-xs text-emerald-200">{de ? 'Du' : 'You'}</span>}
                        {p.id === game.hostId && <span className="ml-auto text-sm text-amber-200">Host</span>}
                        {host && p.id !== playerId && <Button variant="ghost" className="ml-auto px-3" disabled={busy}
                            aria-label={(de ? 'Entfernen ' : 'Remove ') + p.name} onClick={() => setRemove(p)}><UserMinus size={18} /></Button>}
                    </li>)}
                </ul>
                <p className="text-xs text-slate-300">{de ? 'Verbindung weg? Öffne die Startseite im selben Browser und setze das Spiel fort.' : 'Disconnected? Open Home in this browser and resume your game.'}</p>
            </Card>
            <ConfirmDialog isOpen={!!remove} title={de ? 'Platz freigeben?' : 'Free this seat?'}
                message={de ? `${remove?.name} muss vor dem Start erneut beitreten.` : `${remove?.name} will need to join again before the game starts.`}
                confirmLabel={de ? 'Entfernen' : 'Remove'} cancelLabel={t.back} onCancel={() => setRemove(null)}
                onConfirm={() => remove && act(remove)} variant="danger" />
        </div>
    );
}
