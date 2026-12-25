import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import { applyAccent } from './i18n/accents.ts';
import { DEFAULT_SETTINGS } from './i18n/defaults.ts';
import './index.css';

applyAccent(DEFAULT_SETTINGS.accentColor); // until the settings have loaded

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
