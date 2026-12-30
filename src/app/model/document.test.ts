import { describe, expect, it } from 'vitest';
import { DocumentState, analyse, documentReducer, isStale, openDocument } from './document';

const analysed = (state: DocumentState, text: string) => documentReducer(state, { type: 'analysed', text, analysis: analyse(text) });
const loaded = (state: DocumentState, text: string) => documentReducer(state, { type: 'loaded', text, analysis: analyse(text) });

describe('documentReducer', () => {
    it('keeps the last valid grid while an edit is broken', () => {
        const start = openDocument('{"a":1}');
        const broken = analysed(start, '{"a":');
        expect(broken.shown).toBe(start.shown);
        expect(isStale(broken)).toBe(true);
        expect(isStale(analysed(broken, '{"a":2}'))).toBe(false);
    });

    it('never shows an old grid beside a new document that is broken', () => {
        const next = loaded(openDocument('{"a":1}'), '{"b":');
        expect(next.shown).toBeNull();
        expect(next.revision).toBe(1);
    });

    it('clears the grid when the editor is emptied', () => {
        const next = analysed(openDocument('{"a":1}'), '  ');
        expect(next.shown).toBeNull();
        expect(next.analysis.kind).toBe('empty');
    });

    it('keeps the same revision when only the layout changes', () => {
        const text = '{\n  "a": 1\n}';
        const next = documentReducer(openDocument('{"a":1}'), { type: 'reformatted', text, analysis: analyse(text) });
        expect(next).toMatchObject({ text, analysedText: text, revision: 0 });
    });
});

describe('analyse', () => {
    const suggestionFor = (text: string) => {
        const analysis = analyse(text);
        return analysis.kind === 'error' ? analysis.suggestion?.kind ?? null : analysis.kind;
    };

    it('recognises what invalid input was meant to be', () => {
        expect(suggestionFor('<script type="application/ld+json">{}</script>')).toBe('json-ld');
        expect(suggestionFor('{"a":1}\n{"a":2}')).toBe('json-lines');
        expect(suggestionFor('<html></html>')).toBe('html');
        expect(suggestionFor('{oops}')).toBeNull();
    });
});
