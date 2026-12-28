import { ipcMain } from 'electron';
import type { ApiRequests } from '../../shared/ipc';
import { isFromAppPage } from '../windows';
import { backupHandlers } from './backup';
import { phoneHandlers } from './phone';
import { playerHandlers } from './players';
import { settingsHandlers } from './settings';
import { structureHandlers } from './structures';
import { tournamentHandlers } from './tournaments';
import { windowHandlers } from './windows';

export type Handlers = {
    [K in keyof ApiRequests]: (
        ...args: Parameters<ApiRequests[K]>
    ) => ReturnType<ApiRequests[K]> | Promise<ReturnType<ApiRequests[K]>>;
};

// Does not compile unless every request in shared/ipc.ts has a handler.
const handlers: Handlers = {
    ...playerHandlers,
    ...structureHandlers,
    ...tournamentHandlers,
    ...settingsHandlers,
    ...backupHandlers,
    ...phoneHandlers,
    ...windowHandlers,
};

export function registerHandlers() {
    for (const [name, handler] of Object.entries(handlers)) {
        ipcMain.handle(name, (event, ...args: unknown[]) => {
            if (!isFromAppPage(event)) throw new Error('Request from an unknown page');
            return (handler as (...args: unknown[]) => unknown)(...args);
        });
    }
}
