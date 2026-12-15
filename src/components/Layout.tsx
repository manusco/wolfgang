import { useEffect } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { ConnectionStatus } from './ConnectionStatus';
import { useGameStore } from '../store/gameStore';
import { useLanguageStore } from '../store/languageStore';
import { translations } from '../i18n/translations';

export function Layout() {
    const { language } = useLanguageStore();
    const { pathname } = useLocation();
    const phase = useGameStore(s => s.game?.status);
    const inRoom = pathname.startsWith('/game/');
    const dawn = inRoom && (phase === 'DAY' || phase === 'GAMEOVER');
    useEffect(() => { document.documentElement.lang = language; }, [language]);
    useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

    return <div className={'sky ' + (dawn ? 'dawn' : '')}>
        <div className="scenery" aria-hidden="true">
            <div className="stars" />
            <div className="sun" />
            <div className="village" />
        </div>
        <main className="relative mx-auto px-4 pt-4 sm:pt-8 min-h-[100svh] flex flex-col">
            <Outlet />
            <footer className="mt-auto pt-5 pb-2 text-center">
                <Link to="/legal" className="inline-flex items-center min-h-11 text-xs text-slate-300 hover:text-white underline underline-offset-4">
                    {translations[language].legal.footerLink}
                </Link>
            </footer>
        </main>
        <ConnectionStatus />
    </div>;
}
