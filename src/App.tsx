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
import NavIcon, { type NavIconName } from './ui/NavIcon';
import { DEFAULT_LOGO } from './utils/media';
import type { TranslationKey } from './i18n/translations';

const NAV: { to: string; label: TranslationKey; icon: NavIconName }[] = [
    { to: '/', label: 'nav.controlPanel', icon: 'clock' },
    { to: '/players', label: 'nav.players', icon: 'players' },
    { to: '/history', label: 'nav.history', icon: 'history' },
    { to: '/structure', label: 'nav.structure', icon: 'structure' },
    { to: '/settings', label: 'nav.settings', icon: 'settings' },
    { to: '/projector-designer', label: 'nav.projectorDesigner', icon: 'projector' },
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
                <nav className="flex w-[13.5rem] shrink-0 flex-col overflow-y-auto py-6 pl-4 pr-1">
                    <div className="mb-6 flex items-center gap-2.5 pl-2">
                        <img src={DEFAULT_LOGO} alt="" className="h-10 w-10" />
                        <h1 className="text-lg font-bold tracking-tight">{t('nav.appName')}</h1>
                    </div>

                    <div className="flex flex-col gap-1">
                        {NAV.map(({ to, label, icon }) => (
                            <NavLink
                                key={to}
                                to={to}
                                end={to === '/'}
                                className={({ isActive }) =>
                                    `flex min-h-11 items-center gap-2.5 rounded px-3 text-sm transition-colors ${isActive ? 'bg-surface font-semibold shadow-raised ring-1 ring-accent' : 'font-medium text-ink-muted hover:bg-ink/5 hover:text-ink'}`
                                }
                            >
                                <NavIcon name={icon} />
                                {t(label)}
                            </NavLink>
                        ))}
                    </div>

                    <div className="mt-auto pl-3 pt-4 text-xs text-ink-muted">v{__APP_VERSION__}</div>
                </nav>
            )}

            <main className={`relative flex-1 overflow-auto ${isProjector ? '' : '[scrollbar-gutter:stable]'}`}>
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
