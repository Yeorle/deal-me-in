import { app, BrowserWindow, Menu, screen, session } from 'electron';
import path from 'node:path';
import type { ApiEvents } from '../shared/ipc';
import type { ProjectorView } from '../shared/types';
import { getSettings, setSetting } from './db';
import { chooseControlPanelPlace, chooseProjectorDisplay, type WindowPlace } from './display';
import { chooseLanguage, setTextLanguage, text } from './texts';
import { tournamentManager } from './tournament';

// Set by the dev server (vite-plugin-electron); undefined in a build.
const DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];

// Everything here is bundled into dist-electron/, next to dist/ with the renderer.
const ROOT = path.join(import.meta.dirname, '..');
const INDEX_HTML = path.join(ROOT, 'dist', 'index.html');
const ICON = path.join(ROOT, DEV_SERVER_URL ? 'public' : 'dist', 'logo.png');

// Settings key: id of the display the projector was last shown on.
const PROJECTOR_DISPLAY_KEY = 'projectorDisplayId';
// Settings key: where the control panel was, as a WindowPlace.
const CONTROL_PANEL_PLACE_KEY = 'controlPanelPlace';

// The app has at most one window of each kind.
let controlPanel: BrowserWindow | null = null;
let projector: BrowserWindow | null = null;
let projectorView: ProjectorView = 'clock';
let structureEditor: BrowserWindow | null = null;
let editorHasUnsavedChanges = false;

type Payload<K extends keyof ApiEvents> = ApiEvents[K] extends void ? [] : [payload: ApiEvents[K]];

export function send<K extends keyof ApiEvents>(window: BrowserWindow, event: K, ...payload: Payload<K>) {
    if (!window.isDestroyed()) window.webContents.send(event, ...payload);
}

export function broadcast<K extends keyof ApiEvents>(event: K, ...payload: Payload<K>) {
    for (const window of BrowserWindow.getAllWindows()) send(window, event, ...payload);
}

// Whether a request comes from the page of one of the app's windows, and not from a frame
// inside it. Those windows cannot leave the app's page (see createWindow), so there is no
// need to look at the address: Node and Chromium write some of them differently, such as
// a folder called `Poker [2026]`.
export function isFromAppPage(event: Electron.IpcMainInvokeEvent): boolean {
    return BrowserWindow.fromWebContents(event.sender) !== null && event.senderFrame?.parent === null;
}

// The pages need no permission, such as the camera, notifications or the location: files,
// full screen and keeping the display awake work without one. Electron would grant them all.
export function refusePermissions() {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
}

function createWindow(route: string, options: Electron.BrowserWindowConstructorOptions): BrowserWindow {
    const window = new BrowserWindow({
        icon: ICON,
        autoHideMenuBar: true,
        webPreferences: { preload: path.join(import.meta.dirname, 'preload.mjs') },
        ...options,
    });
    // The page may not open windows or navigate away from the app. Reloading counts as
    // navigating to the same address.
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (e) => {
        if (e.url !== window.webContents.getURL()) e.preventDefault();
    });
    reloadAfterCrash(window);

    const loading = DEV_SERVER_URL
        ? window.loadURL(`${DEV_SERVER_URL}#${route}`)
        : // loadFile turns the path into a URL (Windows backslashes, special characters);
          // hand-built file:// strings do not.
          window.loadFile(INDEX_HTML, { hash: route });
    loading.catch((e) => {
        // Closing a window while it loads also ends up here.
        if (!window.isDestroyed()) console.error(`Failed to load ${route}`, e);
    });
    return window;
}

// The tournament lives in this process, so a window whose page crashed only needs
// to load again. Give up if it keeps crashing.
function reloadAfterCrash(window: BrowserWindow) {
    let crashes: number[] = [];
    window.webContents.on('render-process-gone', (_event, details) => {
        if (details.reason === 'clean-exit') return;
        console.error('A window crashed:', details.reason, details.exitCode);
        crashes = [...crashes.filter((time) => Date.now() - time < 60_000), Date.now()];
        if (crashes.length <= 3 && !window.isDestroyed()) window.webContents.reload();
    });
}

function bringToFront(window: BrowserWindow) {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
}

// Runs when the page of the control panel goes away with everything on it: the window closes, or
// the page reloads or crashes. The page itself cannot tell anyone.
let controlPanelGone = () => {};
export function onControlPanelGone(callback: () => void) {
    controlPanelGone = callback;
}

export function getControlPanel() {
    return controlPanel;
}

// Opens the control panel, or brings it to the front. On Windows and Linux the menu entry
// is the only way back once it was closed behind the projector.
export function showControlPanel() {
    if (controlPanel) return bringToFront(controlPanel);
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    const place = chooseControlPanelPlace(
        getSettings()[CONTROL_PANEL_PLACE_KEY],
        screen.getAllDisplays().map((display) => display.workArea),
    );
    const window = createWindow('/', {
        width: Math.min(1280, width),
        height: Math.min(860, height),
        // Smaller than this, the seating and the clock no longer fit side by side.
        minWidth: Math.min(900, width),
        minHeight: Math.min(600, height),
        ...(place && { x: place.x, y: place.y, width: place.width, height: place.height }),
    });
    controlPanel = window;
    if (place) {
        // Again, now that it is on its screen: the size was applied with the scale of the main one.
        window.setBounds(place);
        if (place.isMaximized) window.maximize();
    }
    rememberPlace(window);
    window.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
        if (isMainFrame && !isSameDocument) controlPanelGone();
    });
    window.webContents.on('render-process-gone', () => controlPanelGone());
    window.on('closed', () => {
        controlPanel = null;
        controlPanelGone();
    });
    tournamentManager.addWindow(window);
    tournamentManager.setPrimaryWindow(window); // plays the sounds
}

// Stores where the control panel is once it stays there, so it opens there next time.
function rememberPlace(window: BrowserWindow) {
    const save = () => {
        clearTimeout(timer);
        // In these states Windows does not say whether it was maximized before.
        if (window.isMinimized() || window.isFullScreen()) return;
        // On Wayland the position is made up, and has no effect when it is restored.
        const place: WindowPlace = { ...window.getNormalBounds(), isMaximized: window.isMaximized() };
        try {
            const stored = JSON.stringify(place);
            if (stored !== getSettings()[CONTROL_PANEL_PLACE_KEY]) setSetting(CONTROL_PANEL_PLACE_KEY, stored);
        } catch (e) {
            console.error('Failed to remember where the control panel is', e);
        }
    };
    let timer: NodeJS.Timeout | undefined;
    // While it is dragged this happens all the time.
    const saveSoon = () => {
        clearTimeout(timer);
        timer = setTimeout(save, 500);
    };
    window.on('move', saveSoon);
    window.on('resize', saveSoon);
    window.on('maximize', saveSoon);
    window.on('unmaximize', saveSoon);
    window.on('close', save);
    window.on('closed', () => clearTimeout(timer));
}

export function openProjector() {
    if (projector) return bringToFront(projector);

    const lastDisplay = getSettings()[PROJECTOR_DISPLAY_KEY];
    const controlPanelDisplay = controlPanel
        ? screen.getDisplayMatching(controlPanel.getBounds())
        : screen.getPrimaryDisplay();
    const { workArea } =
        chooseProjectorDisplay(
            screen.getAllDisplays(),
            controlPanelDisplay.id,
            lastDisplay ? Number(lastDisplay) : null,
        ) ?? controlPanelDisplay;
    // The size it has outside full screen, so it can be dragged to another display.
    const width = Math.min(1280, workArea.width);
    const height = Math.min(720, workArea.height);

    const window = createWindow('/projector', {
        width,
        height,
        x: workArea.x + Math.round((workArea.width - width) / 2),
        y: workArea.y + Math.round((workArea.height - height) / 2),
        fullscreen: true,
    });
    projector = window;
    projectorView = 'clock'; // whatever it showed last time
    broadcast('onProjectorView', projectorView);

    // Open on the same display next time. With a single display there was no choice,
    // and remembering it would hide the control panel once a projector is connected.
    window.on('enter-full-screen', () => {
        if (screen.getAllDisplays().length < 2) return;
        try {
            setSetting(PROJECTOR_DISPLAY_KEY, String(screen.getDisplayMatching(window.getBounds()).id));
        } catch (e) {
            console.error('Failed to remember the projector display', e);
        }
    });
    window.webContents.on('before-input-event', (_event, input) => {
        if (input.type === 'keyDown' && input.key === 'Escape' && window.isFullScreen()) window.setFullScreen(false);
    });
    window.on('closed', () => {
        projector = null;
        broadcast('onProjectorView', null);
    });
    tournamentManager.addWindow(window);
}

export function closeProjector() {
    projector?.close();
}

export function getProjectorView(): ProjectorView | null {
    return projector && projectorView;
}

export function setProjectorView(view: ProjectorView) {
    if (!projector) return; // closed meanwhile
    projectorView = view;
    broadcast('onProjectorView', view);
}

export function openStructureEditor(id?: number) {
    if (structureEditor) {
        // The editor decides itself what to do with unsaved changes before showing the
        // requested (or a new) structure.
        send(structureEditor, 'onOpenStructure', id ?? null);
        return bringToFront(structureEditor);
    }
    const window = createWindow(id ? `/structure-editor?id=${id}` : '/structure-editor', {
        width: 900,
        height: 700,
        minWidth: 760,
        minHeight: 480,
    });
    structureEditor = window;
    window.on('closed', () => {
        structureEditor = null;
        editorHasUnsavedChanges = false;
    });
}

export function setEditorHasUnsavedChanges(hasChanges: boolean) {
    editorHasUnsavedChanges = hasChanges;
}

// The editor refuses to close while it has unsaved changes. Quitting would then close
// every other window and leave the clock running with no controls, so stop before that
// and let the editor ask. Returns whether it did.
export function askEditorBeforeQuitting(): boolean {
    if (!structureEditor || !editorHasUnsavedChanges) return false;
    bringToFront(structureEditor);
    structureEditor.close();
    return true;
}

// After a backup import every window has to load the new data. Input is frozen until
// then: a click would change the imported tournament on the basis of the old screen.
export function reloadAllWindowsSoon() {
    // An open editor shows a structure of the replaced data, and would ask about its
    // unsaved changes instead of reloading.
    structureEditor?.destroy();
    for (const window of BrowserWindow.getAllWindows()) window.setEnabled(false);
    // Long enough to read the success message.
    setTimeout(() => {
        for (const window of BrowserWindow.getAllWindows()) {
            window.setEnabled(true);
            window.webContents.reload();
        }
    }, 1500);
}

const getLanguage = () => chooseLanguage(getSettings().language, app.getLocale());

// The settings for the pages. They always contain a language, although none is stored before
// the operator chooses one.
export const getPageSettings = (): Record<string, string> => ({ ...getSettings(), language: getLanguage() });

// Menus and messages follow the language of the pages.
export function applyLanguage() {
    setTextLanguage(getLanguage());
    installAppMenu();
}

function installAppMenu() {
    if (process.platform === 'darwin') return; // macOS has its own, in the system's language
    Menu.setApplicationMenu(
        Menu.buildFromTemplate([
            {
                label: text('menu.file'),
                submenu: [
                    {
                        label: text('menu.showControlPanel'),
                        accelerator: 'CmdOrCtrl+Shift+M',
                        click: showControlPanel,
                    },
                    { type: 'separator' },
                    { role: 'quit', label: text('menu.quit') },
                ],
            },
            {
                label: text('menu.edit'),
                submenu: [
                    { role: 'undo', label: text('menu.undo') },
                    { role: 'redo', label: text('menu.redo') },
                    { type: 'separator' },
                    { role: 'cut', label: text('menu.cut') },
                    { role: 'copy', label: text('menu.copy') },
                    { role: 'paste', label: text('menu.paste') },
                    { role: 'selectAll', label: text('menu.selectAll') },
                ],
            },
            {
                label: text('menu.window'),
                submenu: [
                    { role: 'togglefullscreen', label: text('menu.fullScreen') },
                    { role: 'minimize', label: text('menu.minimize') },
                    { role: 'close', label: text('menu.close') },
                ],
            },
        ]),
    );
}
