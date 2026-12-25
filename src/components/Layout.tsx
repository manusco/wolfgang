import { useEffect, useRef } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { ConnectionStatus } from './ConnectionStatus';
import { useGameStore } from '../store/gameStore';
import { useLanguageStore } from '../store/languageStore';
import { translations } from '../i18n/translations';

export function Layout() {
    const { language } = useLanguageStore();
    const { pathname } = useLocation();
    const phase = useGameStore(s => s.game?.status);
    const persistence = useGameStore(s => s.roomCode ? s.persistence : null);
    const inRoom = pathname.startsWith('/game/');
    const dawn = inRoom && (phase === 'DAY' || phase === 'GAMEOVER');
    const main = useRef<HTMLElement>(null);
    const previousPath = useRef(pathname);
    const t = translations[language];
    const title = inRoom ? t.game.room + ' ' + pathname.slice(6).toUpperCase()
        : pathname === '/create' ? t.lobby.createGame
        : pathname === '/join' ? t.lobby.joinGame
        : pathname === '/legal' ? t.legal.footerLink : 'WolfGang';
    useEffect(() => {
        document.documentElement.lang = language;
        document.title = title === 'WolfGang' ? title : title + ' | WolfGang';
    }, [language, title]);
    useEffect(() => {
        window.scrollTo(0, 0);
        if (previousPath.current !== pathname) main.current?.focus({ preventScroll: true });
        previousPath.current = pathname;
    }, [pathname]);

    return <div className={'sky ' + (dawn ? 'dawn' : '')}>
        <div className="scenery" aria-hidden="true">
            <div className="stars" />
            <div className="sun" />
            <div className="village" />
        </div>
        {persistence && persistence !== 'browser' && <p role="alert"
            className="w-full max-w-md mx-auto px-4 py-3 rounded-xl text-sm bg-amber-950 text-amber-100 border border-amber-300/50">
            {persistence === 'memory'
                ? (language === 'de' ? 'Dein Platz lässt sich nicht speichern. Lass diesen Tab offen und lade die Seite nicht neu.'
                    : 'Your seat can’t be saved. Keep this tab open and don’t reload the page.')
                : (language === 'de' ? 'Dein Platz ist nur in diesem Tab gespeichert. Lass ihn bis zum Spielende offen.'
                    : 'Your seat is saved only in this tab. Keep it open until the game ends.')}
        </p>}
        <main ref={main} tabIndex={-1} aria-label={title} className="outline-none relative mx-auto px-4 pt-4 sm:pt-8 min-h-[100svh] flex flex-col">
            {!inRoom && <a href="https://23moments.com/"
                aria-label={language === 'de' ? 'Zurück zu 23moments' : 'Back to 23moments'}
                className="inline-flex self-start items-center gap-1 min-h-11 text-xs font-bold text-slate-300 hover:text-white hover:underline focus-visible:underline">
                <span aria-hidden="true">←</span> 23moments
            </a>}
            <Outlet />
            <footer className="mt-auto pt-5 pb-2 text-center">
                <Link to="/legal" className="inline-flex items-center min-h-11 text-xs text-slate-300 hover:text-white underline underline-offset-4">
                    {translations[language].legal.footerLink}
                </Link>
            </footer>
        </main>
        {!inRoom && <ConnectionStatus />}
    </div>;
}
