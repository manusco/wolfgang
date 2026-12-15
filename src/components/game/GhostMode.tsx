import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import type { GameState } from '../../types';
import { Card } from '../ui/Card';
import { Recap } from './Ballot';

export function GhostMode({ game, id }: { game: GameState; id: string }) {
    const { language } = useLanguageStore();
    const t = translations[language];
    return <Card className="space-y-4 p-4">
        <Recap game={game} id={id} />
        <h2 className="text-xl font-bold">👻 {t.day.ghostMode}</h2>
        <p>{language === 'de' ? 'Du bist ausgeschieden. Schau still zu und verrate keine Hinweise. Bleib für die nächste Runde hier.' :
            'You’re out. Watch quietly and keep your clues secret. Stay here for the next game.'}</p>
        <h3 className="font-bold">{t.day.livingPlayers}</h3>
        <ul className="space-y-2">{Object.values(game.players).filter(p => p.isAlive).map(p =>
            <li key={p.id} className="[overflow-wrap:anywhere]" translate="no">{p.avatar} {p.name}</li>)}</ul>
    </Card>;
}
