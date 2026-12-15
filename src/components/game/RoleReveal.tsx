import { useState, useRef, useEffect } from 'react';
import { Button } from '../ui/Button';
import type { Role } from '../../types';
import { useGameStore } from '../../store/gameStore';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';

interface RoleRevealProps {
    role: Role;
    avatar: string;
    teammates?: { id: string; name: string; avatar: string }[];
    onContinue: () => void;
    initiallyRevealed?: boolean;
}

const icons = { WOLF: '🐺', VILLAGER: '🧑‍🌾', WITCH: '🧙‍♀️', SEER: '🔮', HUNTER: '🏹' };

export function RoleReveal({ role, avatar, teammates, onContinue, initiallyRevealed = false }: RoleRevealProps) {
    const { language } = useLanguageStore();
    const mode = useGameStore(state => state.game?.mode);
    const t = translations[language];
    const de = language === 'de';
    const [revealed, setRevealed] = useState(initiallyRevealed);
    const dialog = useRef<HTMLDialogElement>(null);
    const wolf = role === 'WOLF';
    const oneShot = mode === 'ONE_SHOT_SEER';
    const goal = wolf ? oneShot ? (de ? 'Überlebe drei Abstimmungen. Nachts greifst du nicht an.' :
        'Survive three votes. You cannot attack at night.') :
        (de ? 'Wähle nachts ein Opfer. Lenke tagsüber den Verdacht von dir ab. Dein Rudel gewinnt, wenn es mindestens so groß ist wie das übrige Dorf.' :
            'Pick a victim at night. Deflect suspicion by day. Your pack wins when it matches or outnumbers the village.') :
        (de ? 'Findet alle Wölfe und wählt sie tagsüber ab.' : 'Find all the wolves and vote them out by day.');
    const ability = {
        WOLF: '',
        VILLAGER: de ? 'Hör gut zu. Frage nach Widersprüchen.' : 'Listen closely. Ask about conflicting stories.',
        WITCH: de ? 'Blockiere einmal den Wolfsangriff und vergifte einmal eine Person. Höchstens ein Trank pro Nacht.' :
            'Block one wolf attack and poison one player per game. Use at most one potion each night.',
        SEER: oneShot ? (de ? 'Du kannst einmal im Spiel eine Person prüfen.' : 'Check one player once in the entire game.') :
            (de ? 'Prüfe jede Nacht, ob eine Person ein Wolf ist.' : 'Each night, check whether one player is a wolf.'),
        HUNTER: t.roleReveal.hunterDescription,
    }[role];

    useEffect(() => {
        const node = dialog.current;
        if (node?.showModal) node.showModal();
        else node?.setAttribute('open', '');
        const hide = () => { if (document.hidden) setRevealed(false); };
        document.addEventListener('visibilitychange', hide);
        return () => {
            document.removeEventListener('visibilitychange', hide);
            node?.close?.();
        };
    }, []);

    return <dialog ref={dialog} aria-labelledby="role-title" onCancel={onContinue}
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] rounded-2xl bg-deep-purple p-5 text-white text-center backdrop:bg-black/95 border border-white/15">
        <h2 id="role-title" className="text-xl font-bold">{t.roleReveal.yourRole}</h2>
        <p className="text-sm text-slate-300 mt-2 mb-5">{t.roleReveal.privateInfo}</p>
        {revealed ? <div className="space-y-4">
            <div className="text-6xl" aria-hidden>{icons[role]}</div>
            <h3 className="text-3xl font-bold">{t.roles[role]}</h3>
            <p className={wolf ? 'text-red-200' : 'text-blue-200'}>{t.roleReveal.team} · {wolf ? t.roleReveal.teamWerewolves : t.roleReveal.teamVillage}</p>
            <p>{goal}</p>
            {ability && <p>{ability}</p>}
            {wolf && !!teammates?.length && <p className="[overflow-wrap:anywhere]">{t.roleReveal.yourPack} · <span translate="no">{teammates.map(p => p.name).join(', ')}</span></p>}
            <Button className="w-full" onClick={onContinue}>{de ? 'Rolle verbergen und weiter' : 'Hide role and continue'}</Button>
        </div> : <>
            <div className="mb-5 text-5xl" aria-hidden>{avatar}</div>
            <Button className="w-full" onClick={() => setRevealed(true)}>{de ? 'Meine Rolle aufdecken' : 'Reveal my role'}</Button>
        </>}
    </dialog>;
}
