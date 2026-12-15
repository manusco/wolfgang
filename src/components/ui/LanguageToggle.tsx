import { useLanguageStore } from '../../store/languageStore';
import { Button } from './Button';

export function LanguageToggle() {
    const { language, toggleLanguage } = useLanguageStore();

    return (
        <Button
            variant="ghost"
            size="sm"
            onClick={toggleLanguage}
            className="absolute top-3 right-3 z-20 text-sm text-slate-100 border border-white/20 hover:bg-white/10 w-11 h-11 rounded-full p-0 flex items-center justify-center transition-transform hover:scale-110"
            aria-label={language === 'de' ? 'Switch to English' : 'Auf Deutsch wechseln'}
        >
            {language === 'de' ? 'EN' : 'DE'}
        </Button>
    );
}
