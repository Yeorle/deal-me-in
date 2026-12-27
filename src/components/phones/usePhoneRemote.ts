import { useEffect, useState } from 'react';
import type { PhoneRemoteState } from '../../../shared/types';

// The phones that control the tournament. Null until it has arrived.
export function usePhoneRemote(): PhoneRemoteState | null {
    const [remote, setRemote] = useState<PhoneRemoteState | null>(null);
    useEffect(() => {
        window.api.getPhoneRemote().then(
            (current) => setRemote((newer) => newer ?? current),
            (e) => console.error('Failed to query the phones', e),
        );
        return window.api.onPhoneRemote(setRemote);
    }, []);
    return remote;
}
