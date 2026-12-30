import { describe, expect, it } from 'vitest';
import { JsonArray } from '../core';
import { movePage, pageContaining } from './paging';
import { VALUE_COLUMN, defaultArrayView, displayOrder, nextSort, tableColumns } from './table-model';

describe('table model', () => {
    it('uses a table only for similar objects', () => {
        expect(defaultArrayView([{ a: 1 }, { a: 2 }])).toBe('table');
        expect(defaultArrayView([{ a: 1 }])).toBe('cards');
        expect(defaultArrayView([{ a: 1 }, 2])).toBe('cards');
        expect(defaultArrayView([{ a: 1 }, { b: 1 }, { c: 1 }])).toBe('cards');
    });

    it('lists columns in first-seen order, with one for plain values', () => {
        expect(tableColumns([{ b: 1 }, 5, { a: 1, b: 2 }])).toEqual(['b', 'a', VALUE_COLUMN]);
    });

    it('sorts naturally and keeps blanks last in both directions', () => {
        const list: JsonArray = [{ v: 'item 10' }, { v: null }, { v: 'item 2' }, {}];
        expect(displayOrder(list, { column: 'v', direction: 1 })).toEqual([2, 0, 1, 3]);
        expect(displayOrder(list, { column: 'v', direction: -1 })).toEqual([0, 2, 1, 3]);
    });

    it('cycles a header through ascending, descending and document order', () => {
        const ascending = nextSort(undefined, 'a');
        const descending = nextSort(ascending, 'a');
        expect([ascending?.direction, descending?.direction, nextSort(descending, 'a')]).toEqual([1, -1, undefined]);
        expect(nextSort(descending, 'b')).toEqual({ column: 'b', direction: 1 });
    });
});

describe('paging', () => {
    it('finds the page for a position and grows it backwards', () => {
        const page = pageContaining(321);
        expect(page).toEqual({ start: 300, count: 100 });
        expect(movePage(page, 'earlier')).toEqual({ start: 200, count: 200 });
    });
});
