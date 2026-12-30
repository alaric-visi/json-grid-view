import { useCallback, useEffect, useReducer } from 'react';
import { readStored } from '../browser';
import { analyse, documentReducer, openDocument } from '../model/document';
import { SAMPLES } from '../model/samples';
import { useDebouncedValue } from './useDebouncedValue';
import { useStoredValue } from './useStoredValue';

/** Above this, the input isn't saved between visits (browser storage is ~5 MB). */
const STORAGE_LIMIT = 2_000_000;
const LARGE_TEXT = 100_000;

/** The document in the editor. Typing is analysed after a pause; loading is analysed at once. */
export function useDocument(storageKey: string | null) {
    const [doc, dispatch] = useReducer(documentReducer, null, () =>
        openDocument(readStored(storageKey, 'input') ?? SAMPLES[0].text));
    const { text, analysedText } = doc;

    useEffect(() => {
        if (text === analysedText) return;
        const delay = text.length > LARGE_TEXT ? 400 : 150;
        const id = window.setTimeout(() => dispatch({ type: 'analysed', text, analysis: analyse(text) }), delay);
        return () => window.clearTimeout(id);
    }, [text, analysedText]);

    const textToStore = useDebouncedValue(text, 800);
    useStoredValue(storageKey, 'input', textToStore.length <= STORAGE_LIMIT ? textToStore : null);

    const edit = useCallback((next: string) => dispatch({ type: 'edited', text: next }), []);
    /** Opens a different document: the grid starts fresh. */
    const load = useCallback((next: string) => dispatch({ type: 'loaded', text: next, analysis: analyse(next) }), []);
    /** Same data, new layout: the grid keeps its open nodes, sorting and selection. */
    const reformat = useCallback((next: string) => dispatch({ type: 'reformatted', text: next, analysis: analyse(next) }), []);

    return { doc, edit, load, reformat };
}
