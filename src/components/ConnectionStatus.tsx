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
        window.addEventListener('offline', disconnected);
        window.addEventListener('online', connected);
        return () => {
            window.removeEventListener('offline', disconnected);
            window.removeEventListener('online', connected);
        };
    }, []);
    if (!offline) return null;
    return (
        <div role="status" className="fixed bottom-0 inset-x-0 z-40 flex justify-center items-center gap-2 text-sm text-white bg-red-950 p-2">
            <WifiOff size={16} />
            {language === 'de' ? 'Offline. Prüfe deine Verbindung.' : 'Offline. Check your connection.'}
        </div>
    );
}
