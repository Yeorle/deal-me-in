import type React from 'react';

// For number inputs: scrolling a form with the pointer over the focused field would
// otherwise change its value.
export const blurOnWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();
