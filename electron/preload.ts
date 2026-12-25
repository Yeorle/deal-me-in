import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import { EVENTS, REQUESTS } from '../shared/ipc';

// Builds `window.api` from the contract in shared/ipc.ts. Only the names listed there are
// reachable: exposing ipcRenderer itself would let any script in the page send anything.
const api: Record<string, unknown> = {
    // The path of a file picked in an <input type="file">, which the page cannot see.
    getPathForFile: (file: File) => webUtils.getPathForFile(file),
};

for (const name of Object.keys(REQUESTS)) {
    api[name] = (...args: unknown[]) => ipcRenderer.invoke(name, ...args);
}

for (const name of Object.keys(EVENTS)) {
    api[name] = (callback: (payload: unknown) => void) => {
        const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
        ipcRenderer.on(name, listener);
        return () => {
            ipcRenderer.removeListener(name, listener);
        };
    };
}

contextBridge.exposeInMainWorld('api', api);
