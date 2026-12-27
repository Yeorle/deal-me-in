import { useCallback, type RefObject } from 'react';

const PATIENCE_MS = 500;

// For after an action that takes away or disables the button that was pressed. The browser then
// forgets where the focus was, and the next Tab starts at the top of the window. The function
// this returns puts the focus on the target instead, if that happens. When exactly depends on
// when the main process answers, so it looks for a moment.
export function useFocusRescue(target: RefObject<HTMLElement | null>) {
    return useCallback(() => {
        const end = performance.now() + PATIENCE_MS;
        const look = () => {
            const focused = document.activeElement;
            if (!focused || focused === document.body || focused.matches(':disabled')) {
                target.current?.focus({ preventScroll: true });
            } else if (performance.now() < end) {
                requestAnimationFrame(look);
            }
        };
        requestAnimationFrame(look);
    }, [target]);
}
