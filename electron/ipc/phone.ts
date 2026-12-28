import type { Handlers } from '.';
import { phoneRemote } from '../phone';

export const phoneHandlers = {
    getPhoneRemote: () => phoneRemote.getState(),
    showPhoneCode: () => phoneRemote.showCode(),
    hidePhoneCode: () => phoneRemote.hideCode(),
    disconnectPhone: (id) => phoneRemote.disconnect(id),
    stopPhoneRemote: () => phoneRemote.stop(),
} satisfies Partial<Handlers>;
