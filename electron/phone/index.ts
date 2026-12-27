import os from 'node:os';
import path from 'node:path';
import { tournamentManager } from '../tournament';
import { broadcast, getPageSettings, onControlPanelGone } from '../windows';
import { findAddresses } from './addresses';
import { readBuiltPage, readDevPage } from './pages';
import { PhoneRemote } from './remote';
import { runPhoneRequest } from './requests';

// Set by the dev server (vite-plugin-electron); undefined in a build.
const DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
// Everything here is bundled into dist-electron/, next to dist/ with the pages.
const PAGES = path.join(import.meta.dirname, '..', 'dist');

// Controls the tournament from phones. The app has one.
export const phoneRemote = new PhoneRemote({
    getState: () => tournamentManager.getState(),
    getSettings: getPageSettings,
    findAddresses: () => findAddresses(os.networkInterfaces()),
    readPage: (target) => (DEV_SERVER_URL ? readDevPage(DEV_SERVER_URL, target) : readBuiltPage(PAGES, target)),
    runRequest: runPhoneRequest,
    onChange: (state) => broadcast('onPhoneRemote', state),
});

tournamentManager.addViewer(phoneRemote);
// The dialog with the code is gone with it, and could not say so.
onControlPanelGone(() => phoneRemote.hideCode());
