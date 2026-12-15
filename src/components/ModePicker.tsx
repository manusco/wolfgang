import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import { modes } from '../i18n/modes';
import { translations } from '../i18n/translations';
import { useLanguageStore } from '../store/languageStore';
import type { GameMode } from '../types';
import { Button } from './ui/Button';

interface ModePickerProps {
    mode: GameMode;
    count?: number;
    expanded: boolean;
    disabled: boolean;
    onToggle?: () => void;
    onPick: (mode: GameMode) => void;
    announcement?: boolean;
    children?: ReactNode;
}

export function ModePicker({ mode, count, expanded, disabled, onToggle, onPick, announcement, children }: ModePickerProps) {
    const { language } = useLanguageStore();
    const de = language === 'de';
    const choices = modes(language, count);
    const [title, rules] = choices[mode];
    const group = useId();
    const toggle = useRef<HTMLButtonElement>(null);
    const wasOpen = useRef(expanded);
    useEffect(() => {
        if (wasOpen.current && !expanded) toggle.current?.focus();
        wasOpen.current = expanded;
    }, [expanded]);
    const beginner = de ? 'Für Einsteiger empfohlen' : 'Recommended for beginners';
    const label = de ? 'Spielmodus' : 'Game mode';
    const compare = count === undefined ? (de ? 'Modi vergleichen' : 'Compare modes') : (de ? 'Modus ändern' : 'Change mode');
    const experience: Record<GameMode, string> = de ? {
        CLASSIC: beginner,
        BLITZ_WOLF: 'Schnelle Entscheidungen',
        ONE_SHOT_SEER: 'Ein Hinweis für das ganze Spiel',
        THE_ACCUSED: 'Überzeugt die anderen',
        SURVIVAL_SPRINT: 'Vertraut eurem Bauchgefühl',
    } : {
        CLASSIC: beginner,
        BLITZ_WOLF: 'Think fast',
        ONE_SHOT_SEER: 'Make one clue count',
        THE_ACCUSED: 'Talk your way out of suspicion',
        SURVIVAL_SPRINT: 'Trust your instincts',
    };

    return <div className="space-y-2 min-w-0">
        <div className="flex items-center justify-between gap-x-3 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-lg font-bold">{title}</h2>
                {count !== undefined && <span className="flex gap-1 items-center text-amber-200 shrink-0 text-sm">
                    <Users size={16} aria-hidden /><span className="sr-only">{translations[language].lobby.players} </span>{count}
                </span>}
            </div>
            {onToggle && <button type="button" ref={toggle} disabled={disabled} onClick={onToggle}
                aria-expanded={expanded} aria-controls={expanded ? group : undefined}
                className="inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-amber-200 hover:text-amber-100 active:text-white disabled:opacity-50">
                {expanded ? (de ? 'Vergleich schließen' : 'Close comparison') : compare}
                <ChevronDown size={16} aria-hidden className={expanded ? 'rotate-180' : ''} />
            </button>}
        </div>
        <div role="status" aria-atomic="true" className="space-y-1">
            {announcement && <p className="text-amber-200 font-semibold text-sm">
                {de ? 'Host hat den Modus geändert · ' : 'Host changed the mode to '}{title}
            </p>}
            {!expanded && <>
                <p className="text-sm font-semibold text-amber-100">{experience[mode]}</p>
                <p className="text-sm text-slate-200">{rules}</p>
            </>}
        </div>
        {expanded && <div id={group} className="space-y-3">
            <fieldset disabled={disabled} className="min-w-0 space-y-2">
                <legend className="eyebrow">{label}</legend>
                {(Object.keys(choices) as GameMode[]).map(id => {
                    const [name, description] = choices[id];
                    const key = group + '-' + id;
                    return <label key={id} className={`flex gap-3 p-3 rounded-xl border cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-amber-200 ${mode === id
                        ? 'border-amber-300 bg-amber-300/10'
                        : 'border-white/15 bg-slate-950/30 hover:border-slate-300'} ${disabled ? 'opacity-60 cursor-wait' : ''}`}>
                        <input type="radio" name={group} value={id} checked={mode === id} onChange={() => onPick(id)}
                            aria-labelledby={key} aria-describedby={key + '-rules'} className="w-5 h-5 mt-0.5 shrink-0 accent-amber-300" />
                        <span className="min-w-0">
                            <strong id={key}>{name}</strong>
                            <span id={key + '-rules'} className="block text-sm text-slate-200">
                                <span className="block font-medium text-amber-100 mb-1">{experience[id]}</span>
                                {description}
                            </span>
                        </span>
                    </label>;
                })}
            </fieldset>
            {children ?? <Button type="button" variant="secondary" className="w-full" disabled={disabled}
                onClick={onToggle}>{de ? 'Fertig' : 'Done'}</Button>}
        </div>}
    </div>;
}
