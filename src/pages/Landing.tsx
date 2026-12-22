import { WolfMark } from '../components/WolfMark';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, Smartphone, Users } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { LanguageToggle } from '../components/ui/LanguageToggle';
import { HowToPlay } from '../components/ui/HowToPlay';
import { useLanguageStore } from '../store/languageStore';
import { useGameStore } from '../store/gameStore';
import { translations } from '../i18n/translations';

export function Landing() {
    const navigate = useNavigate();
    const { language } = useLanguageStore();
    const { roomCode, playerId, playerAvatar, playerName, isHost } = useGameStore();
    const t = translations[language];
    const de = language === 'de';
    const resume = roomCode && playerId;
    const [code, setCode] = useState('');
    const invalid = code.length === 4 && !/^[A-HJ-NP-Z]{4}$/.test(code);

    return (
        <div className="flex-1 flex flex-col items-center justify-center gap-5 w-full max-w-sm mx-auto">
            <LanguageToggle />
            <header className="landing-title relative text-center space-y-2">
                <WolfMark />
                <h1 className="text-4xl sm:text-5xl font-cinzel font-bold">{t.landing.title}</h1>
                <p className="text-lg font-medium">{de ? 'Wer am Tisch ist ein Werwolf?' : 'Who at the table is a werewolf?'}</p>
                <p className="flex items-center justify-center gap-2 text-sm text-slate-200">
                    <Users size={16} aria-hidden />{de ? '4 bis 20 Personen' : '4 to 20 players'}
                    <Smartphone size={16} className="ml-1" aria-hidden />{de ? 'Je ein Handy' : 'One phone each'}
                </p>
            </header>
            {resume && <Card className="w-full space-y-3 p-4">
                <p className="flex items-center justify-between gap-3">
                    <span className="min-w-0 break-words">{playerAvatar} <span translate="no">{playerName}</span>{isHost && ' · Host'}</span>
                    <strong translate="no" className="tracking-widest font-mono text-amber-200">{roomCode}</strong>
                </p>
                <Button className="w-full flex items-center justify-center gap-2" onClick={() => navigate('/game/' + roomCode)}>
                    {t.landing.rejoinGame} <ArrowRight size={18} aria-hidden />
                </Button>
            </Card>}
            <Card className="w-full space-y-4 p-4 sm:p-5">
                <form className="space-y-2" onSubmit={event => {
                    event.preventDefault();
                    if (code.length === 4 && !invalid) navigate('/join?code=' + code);
                }}>
                    <label className="eyebrow block" htmlFor="home-code">{de ? 'Code vom Host' : 'Code from your host'}</label>
                    <div className="flex gap-2">
                        <Input onFocus={() => { void import('./Lobby').catch(() => undefined); }}
                            id="home-code" placeholder="ABCD" value={code} autoComplete="off" autoCapitalize="characters"
                            spellCheck={false} enterKeyHint="go" aria-invalid={invalid}
                            className="text-center font-mono font-bold text-xl tracking-[0.22em] px-2"
                            onChange={event => setCode(event.target.value.toUpperCase().replace(/\s/g, '').slice(0, 4))} />
                        <Button type="submit" className="px-4 shrink-0" variant={resume ? 'secondary' : 'primary'} disabled={code.length !== 4 || invalid}>
                            {t.lobby.join}
                        </Button>
                    </div>
                    {invalid && <p role="alert" className="text-sm text-rose-200">{de ? 'Vier Buchstaben ohne I und O.' : 'Use four letters, excluding I and O.'}</p>}
                </form>
                <div className="border-t border-white/15 pt-4">
                    <Button variant="secondary" onClick={() => navigate('/create')} className="w-full flex items-center justify-center gap-2">
                        <Plus size={18} aria-hidden />{de ? 'Raum erstellen' : 'Create a room'}
                    </Button>
                    <p className="mt-2 text-center text-sm text-slate-300">{de ? 'Eine Person erstellt den Raum und teilt den Code.' : 'One person creates the room and shares the code.'}</p>
                </div>
            </Card>
            <Link to="/recovery" className="text-sm text-slate-300 underline">{de ? "Platz im Spiel übertragen" : "Transfer game seat"}</Link>
            <HowToPlay />
        </div>
    );
}
