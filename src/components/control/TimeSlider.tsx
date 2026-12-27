import React from 'react';
import { formatClock } from '../../utils/format';

interface TimeSliderProps {
    label: string;
    duration: number;
    timeLeft: number;
    onChange: (timeLeft: number) => void;
    onRelease: () => void;
    onCancel: () => void; // the finger was scrolling
}

// Drawn in the colours of the clock panel. The thumb is 20 px wide and stays inside the
// track, so its middle runs from 10 px to 10 px before the end.
const TimeSlider: React.FC<TimeSliderProps> = ({ label, duration, timeLeft, onChange, onRelease, onCancel }) => {
    // To the right is forward in the level, so it leaves less time.
    const passed = duration - timeLeft;
    const share = duration > 0 ? passed / duration : 0;
    return (
        <input
            type="range"
            min={0}
            max={duration}
            value={passed}
            title={label}
            aria-label={label}
            aria-valuetext={formatClock(timeLeft)}
            onChange={(e) => onChange(duration - Number(e.target.value))}
            onPointerUp={onRelease}
            onPointerCancel={onCancel}
            onKeyUp={onRelease}
            onBlur={onRelease}
            className={
                'mt-2 block h-6 w-full shrink-0 cursor-pointer appearance-none rounded-full bg-transparent ' +
                '[&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:rounded-full ' +
                '[&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--clock-soft)_var(--passed),var(--clock-track)_var(--passed))] ' +
                '[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 ' +
                '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full ' +
                '[&::-webkit-slider-thumb]:bg-[color:var(--clock-text)]'
            }
            style={{ '--passed': `calc(10px + (100% - 20px) * ${share})` } as React.CSSProperties}
        />
    );
};

export default TimeSlider;
