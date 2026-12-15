import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import type { GameState } from '../../types';
import { Card } from '../ui/Card';
import { GhostPrediction } from './GhostPrediction';
import { Recap } from './Ballot';

export function GhostMode({ game, id }: { game: GameState; id: string }) {
    const { language } = useLanguageStore();
    const t = translations[language];
    return <Card className="space-y-4 p-4">
        <Recap game={game} id={id} />
        <h2 className="text-xl font-bold">👻 {t.day.ghostMode}</h2>
        <p>{language === 'de' ? 'Du bist ausgeschieden. Schau still zu und verrate keine Hinweise. Bleib für die nächste Runde hier.' :
            'You’re out. Watch quietly and keep your clues secret. Stay here for the next game.'}</p>
        <GhostPrediction game={game} id={id} />
        <h3 className="eyebrow">{t.day.livingPlayers}</h3>
        <ul className="grid gap-2 grid-cols-2">{Object.values(game.players).filter(p => p.isAlive).map(p =>
            <li key={p.id} className="bg-white/5 rounded-lg p-2" translate="no">{p.avatar} {p.name}</li>)}</ul>
    </Card>;
}
