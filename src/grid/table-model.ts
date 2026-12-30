/** Decides how lists are shown as tables: which view, which columns and what order. */
import { JsonArray, JsonObject, JsonValue, LosslessNumber, hasOwn, isPlainObject } from '../core';

export type ArrayView = 'cards' | 'table';

export interface SortState {
    column: string;
    direction: 1 | -1;
}

/** Column used for list items that aren't objects. */
export const VALUE_COLUMN = '\u2063(value)';

const SAMPLE_SIZE = 200;
const MAX_TABLE_COLUMNS = 15;
const MIN_KEY_DENSITY = 0.6;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Lists of similar, flat-ish objects default to a table; everything else to cards. */
export function defaultArrayView(list: JsonArray): ArrayView {
    const sample = list.slice(0, SAMPLE_SIZE);
    if (sample.length < 2 || !sample.every(isPlainObject)) return 'cards';
    const keysPerItem = (sample as JsonObject[]).map(Object.keys);
    const columnCount = new Set(keysPerItem.flat()).size;
    if (columnCount === 0 || columnCount > MAX_TABLE_COLUMNS) return 'cards';
    const density = keysPerItem.flat().length / (sample.length * columnCount);
    return density >= MIN_KEY_DENSITY ? 'table' : 'cards';
}

/** Every key used by the objects in a list, in first-seen order. */
export function tableColumns(list: JsonArray): string[] {
    const columns = new Set<string>();
    let hasPlainValues = false;
    for (const item of list) {
        if (isPlainObject(item)) Object.keys(item).forEach((key) => columns.add(key));
        else hasPlainValues = true;
    }
    return hasPlainValues ? [...columns, VALUE_COLUMN] : [...columns];
}

/** What a list item has in a column, or undefined where the cell is blank. */
export function cellValue(item: JsonValue, column: string): JsonValue | undefined {
    if (column === VALUE_COLUMN) return isPlainObject(item) ? undefined : item;
    return isPlainObject(item) && hasOwn(item, column) ? item[column] : undefined;
}

/** Clicking a header goes ascending, descending, then back to document order. */
export function nextSort(current: SortState | undefined, column: string): SortState | undefined {
    if (current?.column !== column) return { column, direction: 1 };
    return current.direction === 1 ? { column, direction: -1 } : undefined;
}

function typeRank(v: JsonValue): number {
    if (typeof v === 'number' || v instanceof LosslessNumber) return 0;
    if (typeof v === 'string') return 1;
    if (typeof v === 'boolean') return 2;
    return 3;
}

function compareValues(a: JsonValue, b: JsonValue): number {
    const rank = typeRank(a);
    if (rank !== typeRank(b)) return rank - typeRank(b);
    if (rank === 1) return collator.compare(a as string, b as string);
    return rank === 3 ? 0 : Number(a) - Number(b);
}

/** Item indexes in display order. Blank cells go last in both directions. */
export function displayOrder(list: JsonArray, sort: SortState | undefined): number[] {
    const order = list.map((_, i) => i);
    if (!sort) return order;
    const values = list.map((item) => cellValue(item, sort.column) ?? null);
    return order.sort((a, b) => {
        const va = values[a];
        const vb = values[b];
        if (va === null || vb === null) return Number(va === null) - Number(vb === null) || a - b;
        return compareValues(va, vb) * sort.direction || a - b;
    });
}
