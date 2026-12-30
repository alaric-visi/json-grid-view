import { useEffect, useRef } from 'react';

/** Calls back when / is pressed anywhere outside a text field. */
export function useSearchShortcut(onSearch: () => void): void {
    const latest = useRef(onSearch);
    latest.current = onSearch;

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
            if ((e.target as HTMLElement).closest?.('input, textarea, select, dialog, [contenteditable="true"]')) return;
            e.preventDefault();
            latest.current();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);
}
