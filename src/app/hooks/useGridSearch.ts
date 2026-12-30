import { RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SearchMatch, findMatches } from '../../core';
import { JSONGrid } from '../../grid';
import { DocumentState } from '../model/document';
import { useDebouncedValue } from './useDebouncedValue';

const SEARCH_LIMIT = 2000;
const NO_RESULTS: { matches: SearchMatch[]; truncated: boolean } = { matches: [], truncated: false };

function summarise(query: string, total: number, truncated: boolean, active: number): string {
    if (!query.trim()) return '';
    if (total === 0) return 'No matches';
    return `${(active + 1).toLocaleString()} of ${total.toLocaleString()}${truncated ? '+' : ''}`;
}

/** Searches the shown document and steps through the matches in the grid. */
export function useGridSearch(gridRef: RefObject<JSONGrid | null>, { shown, revision }: DocumentState) {
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);
    const settledQuery = useDebouncedValue(query, 200);
    const lastJump = useRef('');

    const { matches, truncated } = useMemo(
        () => (shown ? findMatches(shown.value, settledQuery, SEARCH_LIMIT) : NO_RESULTS),
        [shown, settledQuery],
    );

    const reveal = useCallback((index: number) => {
        const grid = gridRef.current;
        const match = matches[index];
        if (!grid || !match) return;
        const element = grid.reveal(match.path, match.kind);
        grid.setActiveMatch(match);
        element?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
        setActiveIndex(index);
    }, [gridRef, matches]);

    useEffect(() => {
        gridRef.current?.setMatches(matches);
        const jump = `${revision}:${settledQuery}`;
        if (jump !== lastJump.current) {
            lastJump.current = jump;
            setActiveIndex(0);
            reveal(0);
        } else {
            // The data changed under an existing search: keep highlights, don't jump.
            setActiveIndex((i) => Math.max(0, Math.min(i, matches.length - 1)));
        }
    }, [gridRef, matches, revision, settledQuery, reveal]);

    const step = (delta: 1 | -1) => {
        if (matches.length) reveal((activeIndex + delta + matches.length) % matches.length);
    };

    return {
        query,
        setQuery,
        step,
        hasMatches: matches.length > 0,
        summary: summarise(settledQuery, matches.length, truncated, activeIndex),
    };
}

export type GridSearch = ReturnType<typeof useGridSearch>;
