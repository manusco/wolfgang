import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { exportSeat, importSeat, loadSession, type ImportSeatResult } from '../lib/sessionStorage';
import { useGameStore } from '../store/gameStore';
import { useLanguageStore } from '../store/languageStore';

export function SeatRecovery() {
    const de = useLanguageStore(state => state.language) === 'de';
    const [status, setStatus] = useState<ImportSeatResult | 'empty' | null>(null);
    const [busy, setBusy] = useState(false);
    const exportFile = () => {
        const data = exportSeat();
        if (!data) { setStatus('empty'); return; }
        const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'wolfgang-seat.json';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const importFile = async (file: File) => {
        setBusy(true);
        try {
            // An unsaved memory-only seat must never be replaced by an import.
            if (file.size > 16384) { setStatus('invalid'); return; }
            const data = await file.text();
            const apply = () => {
                const current = useGameStore.getState();
                const saved = loadSession();
                if (current.roomCode && (current.persistence === 'memory' ||
                    saved?.roomCode !== current.roomCode || saved.playerId !== current.playerId)) return 'conflict' as const;
                return importSeat(data);
            };
            const result = navigator.locks
                ? await navigator.locks.request('wolfgang-seat-import', apply)
                : apply();
            setStatus(result);
            if (result === 'imported') {
                const seat = loadSession();
                if (seat) useGameStore.setState({ ...seat, game: null });
                await useLanguageStore.persist.rehydrate();
            }
        } catch { setStatus('invalid'); }
        finally { setBusy(false); }
    };
    const messages = {
        imported: de ? 'Dein Platz wurde importiert.' : 'Game seat imported.',
        conflict: de ? 'Ein anderer Platz im Spiel ist bereits gespeichert und bleibt erhalten.' : 'A different game seat is already saved. It has been preserved.',
        invalid: de ? 'Die Datei ist ungültig oder abgelaufen.' : 'This file is invalid or expired.',
        unavailable: de ? 'Dein Platz konnte nicht gespeichert werden.' : 'The game seat could not be saved.',
        empty: de ? 'Kein gespeicherter Platz im Spiel vorhanden.' : 'No saved game seat was found.',
    };
    return <Card className="max-w-sm mx-auto w-full space-y-4 p-5">
        <h1 className="text-2xl font-cinzel font-bold">{de ? 'Platz im Spiel übertragen' : 'Transfer game seat'}</h1>
        <p>{de ? 'Exportiere deinen Platz im Spiel auf der bisherigen Seite und importiere die Datei auf der neuen Seite. Kehre danach zum Spiel zurück.' : 'Export your game seat on the old site and import the file on the new site. Then return to your game.'}</p>
        {import.meta.env.BASE_URL !== '/' && <a className="block underline underline-offset-4 text-amber-200" href="https://wolfgang.23moments.com/recovery/">{de ? 'Bisherige Seite zur Übertragung öffnen' : 'Open recovery on the old site'}</a>}
        <p className="text-sm text-amber-200">{de ? 'Die Datei ist privat. Teile sie nicht mit anderen Personen.' : 'Keep this file private. Do not share it with other players.'}</p>
        <Button type="button" className="w-full" onClick={exportFile} disabled={busy}>{de ? 'Platz exportieren' : 'Export game seat'}</Button>
        <label className="block space-y-2">
            <span>{de ? 'Platz importieren' : 'Import game seat'}</span>
            <input type="file" accept=".json,application/json" className="block w-full text-sm" disabled={busy} onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void importFile(file);
            }} />
        </label>
        {status && <p role="status">{messages[status]}</p>}
        <Link to="/" className="block underline text-center">{de ? 'Startseite' : 'Home'}</Link>
    </Card>;
}
