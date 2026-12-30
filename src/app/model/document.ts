/**
 * The document being edited, as one state value with explicit transitions.
 * Pure, so every rule about what the grid shows can be tested without React.
 */
import {
    JsonArray,
    JsonParseError,
    JsonStats,
    JsonValue,
    computeStats,
    countJsonLdBlocks,
    parseJson,
    parseJsonLines,
    toParseError,
    utf8Length,
} from '../../core';

export interface ParsedDocument {
    value: JsonValue;
    stats: JsonStats;
    bytes: number;
}

/** What invalid input looks like it was meant to be. */
export type Suggestion =
    | { kind: 'json-ld'; count: number }
    | { kind: 'json-lines'; records: JsonArray }
    | { kind: 'html' }
    | null;

export type Analysis =
    | { kind: 'empty' }
    | { kind: 'ok'; document: ParsedDocument }
    | { kind: 'error'; error: JsonParseError; suggestion: Suggestion };

function suggestionFor(text: string): Suggestion {
    const count = countJsonLdBlocks(text);
    if (count) return { kind: 'json-ld', count };
    const records = parseJsonLines(text);
    if (records) return { kind: 'json-lines', records };
    return /^\s*</.test(text) ? { kind: 'html' } : null;
}

export function analyse(text: string): Analysis {
    if (!text.trim()) return { kind: 'empty' };
    try {
        const value = parseJson(text);
        return { kind: 'ok', document: { value, stats: computeStats(value), bytes: utf8Length(text) } };
    } catch (e) {
        return { kind: 'error', error: toParseError(e, text), suggestion: suggestionFor(text) };
    }
}

export interface DocumentState {
    /** What is in the editor. */
    text: string;
    /** The text that `analysis` describes. Behind `text` while the user is typing. */
    analysedText: string;
    analysis: Analysis;
    /** What the grid shows: the last valid version of this document. */
    shown: ParsedDocument | null;
    /** Changes when a different document is loaded, so the grid knows to start fresh. */
    revision: number;
}

export type DocumentAction =
    | { type: 'edited'; text: string }
    | { type: 'analysed'; text: string; analysis: Analysis }
    | { type: 'loaded'; text: string; analysis: Analysis }
    | { type: 'reformatted'; text: string; analysis: Analysis };

/** While typing, an error keeps the last valid grid on screen. An empty editor clears it. */
function shownAfter(analysis: Analysis, previous: ParsedDocument | null): ParsedDocument | null {
    if (analysis.kind === 'ok') return analysis.document;
    return analysis.kind === 'error' ? previous : null;
}

export function documentReducer(state: DocumentState, action: DocumentAction): DocumentState {
    const { text } = action;
    if (action.type === 'edited') return { ...state, text };

    const { analysis } = action;
    switch (action.type) {
        case 'analysed':
            return { ...state, analysedText: text, analysis, shown: shownAfter(analysis, state.shown) };
        case 'reformatted':
            return { ...state, text, analysedText: text, analysis, shown: shownAfter(analysis, state.shown) };
        case 'loaded':
            // A new document never sits next to the old document's grid.
            return { text, analysedText: text, analysis, shown: shownAfter(analysis, null), revision: state.revision + 1 };
    }
}

export function openDocument(text: string): DocumentState {
    const analysis = analyse(text);
    return { text, analysedText: text, analysis, shown: shownAfter(analysis, null), revision: 0 };
}

export const isStale = ({ analysis, shown }: DocumentState): boolean => analysis.kind === 'error' && shown !== null;
