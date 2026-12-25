import { useEffect, useState } from 'react';
import { formatEuropeanTime } from '../../utils/format';

// The time of day, such as "20:15".
export function useWallClock(): string {
    const [time, setTime] = useState(() => formatEuropeanTime(new Date()));
    useEffect(() => {
        const interval = setInterval(() => setTime(formatEuropeanTime(new Date())), 1000);
        return () => clearInterval(interval);
    }, []);
    return time;
}
