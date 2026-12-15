import { useState, useRef, useEffect } from 'react';
import { Button } from '../ui/Button';
import type { Role } from '../../types';
import { useGameStore } from '../../store/gameStore';
import { useLanguageStore } from '../../store/languageStore';
import { translations } from '../../i18n/translations';
import { isProtectedOpening } from '../../lib/gameLogic';
import { Emblem } from './Emblem';
import { SeerNotes } from './Journal';

interface RoleRevealProps {
    role: Role;
    avatar: string;
    teammates?: { id: string; name: string; avatar: string }[];
    onContinue: () => void;
    onDismiss?: () => void;
    initiallyRevealed?: boolean;
}

export function RoleReveal({ role, avatar, teammates, onContinue, onDismiss, initiallyRevealed = false }: RoleRevealProps) {
    const { language } = useLanguageStore();
    const { game, playerId } = useGameStore();
    const mode = game?.mode;
    const opening = game && isProtectedOpening(game);
    const t = translations[language];
    const de = language === 'de';
    const [revealed, setRevealed] = useState(initiallyRevealed);
    const dialog = useRef<HTMLDialogElement>(null);
    const wolf = role === 'WOLF';
    const oneShot = mode === 'ONE_SHOT_SEER';
    const goal = wolf ? opening ? (de ? 'Du bestimmst, wer am Morgen zuerst spricht. Du darfst dich selbst wählen. Ab der nächsten Nacht jagst du. Erreiche das Finale zu zweit.' :
        'Choose who speaks first at dawn. You can pick yourself. Start hunting next night. Reach the final two to win.') :
        oneShot ? (de ? 'Überlebe drei Abstimmungen oder erreiche das Finale zu zweit. Nachts greifst du nicht an.' :
        'Survive three votes or reach the final two. You cannot attack at night.') :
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

    return <dialog ref={dialog} aria-labelledby="role-title" onCancel={onDismiss}
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] rounded-2xl bg-deep-purple p-5 text-white text-center backdrop:bg-black/95 border border-white/15">
        <h2 id="role-title" className="eyebrow">{t.roleReveal.yourRole}</h2>
        <p className="text-xs text-slate-300 mt-1 mb-3">{de ? 'Schütze deinen Bildschirm vor Blicken.' : 'Keep your screen out of sight.'}</p>
        {revealed ? <div className="space-y-3">
            <Emblem role={role} />
            <h3 className="text-3xl font-bold">{t.roles[role]}</h3>
            <p className={wolf ? 'text-red-200' : 'text-blue-200'}>{t.roleReveal.team} · {wolf ? t.roleReveal.teamWerewolves : t.roleReveal.teamVillage}</p>
            <div className="text-left space-y-2 border-t border-white/10 pt-3">
                <h4 className="eyebrow">{de ? 'Dein Ziel' : 'Your goal'}</h4>
                <p>{goal}</p>
                {ability && <p className="rounded-xl bg-sky-300/10 text-sky-100 p-3 font-semibold">{ability}</p>}
            {opening && !wolf && <p className="text-sm leading-relaxed text-slate-300">{de ? 'Heute Nacht stirbt niemand. Der Wolf bestimmt, wer zuerst spricht, und darf sich selbst wählen.' :
                'Nobody dies tonight. The wolf chooses who speaks first and may choose themselves.'}</p>}
            </div>
            {role === 'SEER' && game && playerId && game.players[playerId]?.role === 'SEER' &&
                <SeerNotes game={game} id={playerId} />}
            {wolf && !!teammates?.length && <p className="[overflow-wrap:anywhere]">{t.roleReveal.yourPack} · <span translate="no">{teammates.map(p => p.name).join(', ')}</span></p>}
            {wolf && game?.status === 'NIGHT' && teammates?.length && game.players[playerId ?? '']?.isAlive ? (
                <div className="bg-black/25 p-3 rounded-xl text-sm space-y-1">
                    <p className="eyebrow">{de ? 'Wahl des Rudels' : 'Pack choices'}</p>
                    {Object.values(game.players).filter(p => p.isAlive && p.role === 'WOLF').map(p =>
                        <p key={p.id}><span translate="no">{p.name}</span> → {game.players[game.nightActions.wolfVotes[p.id]]?.name || (de ? 'noch offen' : 'undecided')}</p>)}
                </div>
            ) : null}
            <Button className="w-full sticky bottom-0" onClick={onContinue}>{de ? 'Rolle verbergen und weiter' : 'Hide role and continue'}</Button>
        </div> : <>
            <div className="mb-5 text-5xl" aria-hidden>{avatar}</div>
            <Button className="w-full" onClick={() => setRevealed(true)}>{de ? 'Meine Rolle aufdecken' : 'Reveal my role'}</Button>
        </>}
    </dialog>;
}
