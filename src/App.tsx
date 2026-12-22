import { lazy, Suspense } from 'react';
import { BrowserRouter, Outlet, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Landing } from './pages/Landing';
import { Legal } from './pages/Legal';
import { SeatRecovery } from './pages/SeatRecovery';
import { translations } from './i18n/translations';
import { useLanguageStore } from './store/languageStore';

const Lobby = lazy(() => import('./pages/Lobby').then(({ Lobby }) => ({ default: Lobby })));
const Game = lazy(() => import('./pages/Game').then(({ Game }) => ({ default: Game })));

function RoomRoutes() {
    const language = useLanguageStore(state => state.language);
    return (
        <Suspense fallback={<p role="status" className="mx-auto my-auto text-slate-200">{translations[language].lobby.loading}</p>}>
            <Outlet />
        </Suspense>
    );
}

function App() {
    return (
        <BrowserRouter basename={import.meta.env.BASE_URL}>
            <Routes>
                <Route element={<Layout />}>
                    <Route path="/" element={<Landing />} />
                    <Route path="/legal" element={<Legal />} />
                    <Route path="/recovery" element={<SeatRecovery />} />
                    <Route element={<RoomRoutes />}>
                        <Route path="/create" element={<Lobby isHost={true} />} />
                        <Route path="/join" element={<Lobby isHost={false} />} />
                        <Route path="/game/:gameId" element={<Game />} />
                    </Route>
                </Route>
            </Routes>
        </BrowserRouter>
    );
}

export default App;
