import React from 'react';
import ReactDOM from 'react-dom/client';
import ErrorBoundary from '../components/ErrorBoundary';
import { applyAccent } from '../i18n/accents';
import { DEFAULT_SETTINGS } from '../i18n/defaults';
import { SettingsProvider } from '../i18n/SettingsContext';
import '../index.css';
import { Connection } from './connection';
import PhoneApp from './PhoneApp';

// The page a phone gets (electron/phone/). It is one of the app's pages, but in a browser: there
// is no preload, so the connection takes its place.

applyAccent(DEFAULT_SETTINGS.accentColor); // until the settings have arrived

const connection = new Connection();
window.api = connection.api as Window['api'];
connection.start();

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <SettingsProvider>
            <ErrorBoundary>
                <PhoneApp connection={connection} />
            </ErrorBoundary>
        </SettingsProvider>
    </React.StrictMode>,
);
