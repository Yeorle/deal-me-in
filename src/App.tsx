import React, { useEffect } from 'react';
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import PlayerManagement from './components/PlayerManagement';
import PlayerProfile from './components/PlayerProfile';
import StructureEditor from './components/structure/StructureEditor';
import StructureList from './components/structure/StructureList';
import ControlPanel from './components/control/ControlPanel';
import TournamentHistory from './components/TournamentHistory';
import TournamentResultsView from './components/TournamentResultsView';
import ProjectorView from './components/projector/ProjectorView';
import ProjectorDesigner from './components/projector/ProjectorDesigner';
import Settings from './components/Settings';
import SeatMovePopup from './components/control/SeatMovePopup';
import ErrorBoundary from './components/ErrorBoundary';
import SoundCuePlayer from './utils/SoundCuePlayer';
import { SettingsProvider } from './i18n/SettingsContext';
import { useSettings } from './i18n/useSettings';
import type { TranslationKey } from './i18n/translations';

const NAV: { to: string; label: TranslationKey }[] = [
    { to: '/', label: 'nav.controlPanel' },
    { to: '/players', label: 'nav.players' },
    { to: '/history', label: 'nav.history' },
    { to: '/structure', label: 'nav.structure' },
    { to: '/settings', label: 'nav.settings' },
    { to: '/projector-designer', label: 'nav.projectorDesigner' },
];

const AppContent: React.FC = () => {
    const location = useLocation();
    const { t } = useSettings();
    const isStructureEditor = location.pathname.includes('structure-editor');
    const isProjector = location.pathname === '/projector';

    // The title of the window.
    const title = isProjector ? 'nav.projectorDesigner' : isStructureEditor ? 'nav.structure' : null;
    useEffect(() => {
        document.title = title ? `${t(title)} – ${t('nav.appName')}` : t('nav.appName');
    }, [title, t]);

    return (
        <div className="flex h-screen bg-surface-sunken text-ink font-sans">
            {!isStructureEditor && !isProjector && (
                <nav className="w-56 shrink-0 bg-surface border-r border-line flex flex-col">
                    <div className="px-5 py-6 border-b border-line">
                        <h1 className="text-base font-semibold tracking-tight">{t('nav.appName')}</h1>
                    </div>

                    <div className="flex flex-col gap-1 p-3">
                        {NAV.map(({ to, label }) => (
                            <NavLink
                                key={to}
                                to={to}
                                end={to === '/'}
                                className={({ isActive }) =>
                                    `rounded px-3 py-2 text-sm transition-colors ${isActive ? 'bg-accent text-white' : 'text-ink hover:bg-line-soft'}`
                                }
                            >
                                {t(label)}
                            </NavLink>
                        ))}
                    </div>

                    <div className="mt-auto px-5 py-4 border-t border-line text-xs text-ink-muted">
                        v{__APP_VERSION__}
                    </div>
                </nav>
            )}

            <main className="flex-1 overflow-auto bg-surface-sunken text-ink relative">
                <Routes>
                    <Route path="/" element={<ControlPanel />} />
                    <Route path="/players" element={<PlayerManagement />} />
                    <Route path="/players/:id" element={<PlayerProfile />} />
                    <Route path="/history" element={<TournamentHistory />} />
                    <Route path="/history/:id" element={<TournamentResultsView />} />
                    <Route path="/structure" element={<StructureList />} />
                    <Route path="/structure-editor" element={<StructureEditor />} />
                    <Route path="/projector" element={<ProjectorView />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/projector-designer" element={<ProjectorDesigner />} />
                </Routes>

                {/* Mounted on every main-window route (the operator may be on
                    /players or /history when a merge/balance fires), but never
                    on the projector or structure-editor windows — those don't
                    need seat-move interruptions. */}
                {!isStructureEditor && !isProjector && <SeatMovePopup />}
            </main>
        </div>
    );
};

const App: React.FC = () => {
    return (
        <SettingsProvider>
            <SoundCuePlayer />
            <ErrorBoundary>
                <HashRouter>
                    <AppContent />
                </HashRouter>
            </ErrorBoundary>
        </SettingsProvider>
    );
};

export default App;
