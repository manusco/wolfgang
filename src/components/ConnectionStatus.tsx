import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useLanguageStore } from '../store/languageStore';

// Room connectivity is measured by the live Firestore listener in useRoom.
// Outside a room, don't claim server health based on a one-off probe.
export function ConnectionStatus() {
    const { language } = useLanguageStore();
    const [offline, setOffline] = useState(!navigator.onLine);
    useEffect(() => {
        const disconnected = () => setOffline(true);
        const connected = () => setOffline(false);
        const refresh = () => setOffline(!navigator.onLine);
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('pageshow', refresh);
        window.addEventListener('offline', disconnected);
        window.addEventListener('online', connected);
        return () => {
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('pageshow', refresh);
            window.removeEventListener('offline', disconnected);
            window.removeEventListener('online', connected);
        };
    }, []);
    return (
        <div role="status" aria-atomic="true">
            {offline && <div className="fixed bottom-0 inset-x-0 z-40 flex justify-center items-center gap-2 text-sm text-white bg-red-950 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))]">
                <WifiOff aria-hidden size={16} />
                {language === 'de' ? 'Offline. Prüfe deine Verbindung.' : 'Offline. Check your connection.'}
            </div>}
        </div>
    );
}
