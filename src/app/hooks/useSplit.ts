import { KeyboardEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { readStored } from '../browser';
import { useDebouncedValue } from './useDebouncedValue';
import { useStoredValue } from './useStoredValue';

export const MIN_SPLIT = 22;
export const MAX_SPLIT = 78;
const DEFAULT_SPLIT = 50;

const clamp = (percent: number): number => Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, percent));

function storedSplit(storageKey: string | null): number {
    const percent = parseFloat(readStored(storageKey, 'splitPercent') ?? '');
    return Number.isNaN(percent) ? DEFAULT_SPLIT : clamp(percent);
}

/** The draggable, keyboard-accessible divider between the panels. */
export function useSplit(storageKey: string | null) {
    const [percent, setPercent] = useState(() => storedSplit(storageKey));
    const [isResizing, setIsResizing] = useState(false);
    const workspaceRef = useRef<HTMLElement>(null);

    const percentToStore = useDebouncedValue(percent, 400);
    useStoredValue(storageKey, 'splitPercent', percentToStore === DEFAULT_SPLIT ? null : percentToStore.toFixed(2));

    // Text would otherwise be selected as the pointer crosses the panels.
    useEffect(() => {
        document.body.classList.toggle('is-resizing', isResizing);
        return () => document.body.classList.remove('is-resizing');
    }, [isResizing]);

    const onKeyDown = (e: KeyboardEvent) => {
        const step = e.shiftKey ? 5 : 2;
        const targets: Record<string, number> = {
            ArrowLeft: percent - step,
            ArrowRight: percent + step,
            Home: MIN_SPLIT,
            End: MAX_SPLIT,
            Enter: DEFAULT_SPLIT,
            ' ': DEFAULT_SPLIT,
        };
        if (!(e.key in targets)) return;
        e.preventDefault();
        setPercent(clamp(targets[e.key]));
    };

    const dividerProps = {
        onKeyDown,
        onDoubleClick: () => setPercent(DEFAULT_SPLIT),
        // Capturing the pointer sends every move here, even outside the divider or the window.
        onPointerDown: (e: PointerEvent) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsResizing(true);
        },
        onPointerMove: (e: PointerEvent) => {
            const bounds = workspaceRef.current?.getBoundingClientRect();
            if (isResizing && bounds?.width) setPercent(clamp(((e.clientX - bounds.left) / bounds.width) * 100));
        },
        onLostPointerCapture: () => setIsResizing(false),
    };

    return { percent, isResizing, workspaceRef, dividerProps };
}
