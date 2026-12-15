import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { ArrowRight, Moon, Users } from 'lucide-react';
import { LanguageToggle } from '../components/ui/LanguageToggle';
import { useLanguageStore } from '../store/languageStore';
import { useGameStore } from '../store/gameStore';
import { translations } from '../i18n/translations';
import { HowToPlay } from '../components/ui/HowToPlay';

export function Landing() {
    const navigate = useNavigate();
    const { language } = useLanguageStore();
    const { roomCode, playerId, playerAvatar, playerName, isHost } = useGameStore();
    const t = translations[language].landing;
    const de = language === 'de';
    const resume = roomCode && playerId;

    return (
        <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full max-w-md mx-auto">
            <LanguageToggle />
            <div className="text-center space-y-3">
                <img src="/logo.png" alt="" className="w-24 h-24 mx-auto object-contain drop-shadow-2xl" />
                <h1 className="text-4xl sm:text-6xl font-cinzel font-bold">{t.title}</h1>
                <p className="text-lg text-slate-100">{de ? 'Wer am Tisch ist ein Werwolf?' : 'Who at the table is a werewolf?'}</p>
                <p className="text-sm text-slate-300">{de ? '4 bis 20 Personen · Ein Handy pro Person' : '4 to 20 players · One phone each'}</p>
            </div>

            {resume && (
                <div className="w-full rounded-2xl p-4 bg-emerald-950/60 border border-emerald-200/30 space-y-3">
                    <p className="text-center break-words">
                        {playerAvatar} <span translate="no">{playerName}</span> {isHost && '· Host'} · <strong>{roomCode}</strong>
                    </p>
                    <Button className="w-full flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 shadow-none"
                        onClick={() => navigate(`/game/${roomCode}`)}>
                        {t.rejoinGame} <ArrowRight className="w-5 h-5" />
                    </Button>
                </div>
            )}

            <section className="flex flex-col gap-3 w-full">
                <p className="text-center text-slate-300 text-sm">
                    {de ? 'Eine Person erstellt den Raum. Alle anderen geben den Code ein.' : 'One person creates the room. Everyone else enters the code.'}
                </p>
                <Button variant={resume ? 'secondary' : 'primary'} onClick={() => navigate('/join')}
                    className="w-full flex items-center justify-center gap-2">
                    <Users className="w-5 h-5" />{de ? 'Code eingeben' : 'Enter room code'}
                </Button>
                <Button variant="secondary" onClick={() => navigate('/create')} className="w-full flex items-center justify-center gap-2">
                    <Moon className="w-5 h-5" />{de ? 'Raum erstellen' : 'Create a room'}
                </Button>
            </section>
            <HowToPlay />
        </div>
    );
}
