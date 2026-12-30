import { stringifyJson } from './stringify';
import { JsonArray, JsonObject, JsonValue, LosslessNumber, isContainer, isPlainObject } from './types';

const MAX_INDEXED_ARRAY = 10;

function csvText(value: JsonValue): string {
    if (value === null) return '';
    if (value instanceof LosslessNumber) return value.raw;
    if (isContainer(value)) return stringifyJson(value, 0);
    if (typeof value === 'string') {
        // Spreadsheets run cells that start with = + - @ as formulas. Data from the web
        // (or a phone number like +44...) could do something unexpected, so neutralise it.
        if (/^[=+\-@\t\r]/.test(value) && !/^[+-]?\d+(\.\d+)?$/.test(value)) return `'${value}`;
        return value;
    }
    return String(value);
}

function flattenInto(row: Map<string, string>, obj: JsonObject, prefix: string): void {
    for (const key of Object.keys(obj)) {
        const column = prefix ? `${prefix}.${key}` : key;
        const v = obj[key];
        if (isPlainObject(v)) {
            if (Object.keys(v).length) flattenInto(row, v, column);
            else row.set(column, '');
        } else if (Array.isArray(v)) {
            const allPrimitive = v.every((item) => !isContainer(item));
            if (allPrimitive && v.length <= MAX_INDEXED_ARRAY) {
                v.forEach((item, i) => row.set(`${column}[${i}]`, csvText(item)));
            } else if (allPrimitive) {
                row.set(column, v.map(csvText).join('; '));
            } else {
                row.set(column, stringifyJson(v, 0));
            }
        } else {
            row.set(column, csvText(v));
        }
    }
}

function csvCell(text: string): string {
    return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Converts a list to CSV. Nested objects become dotted columns (offers.price),
 * short lists become indexed columns (keys[0], keys[1]) and anything deeper is
 * written as compact JSON. Starts with a byte order mark so Excel reads UTF-8.
 */
export function toCsv(items: JsonArray): string {
    const columnSet = new Set<string>(); // keeps first-seen order
    const rows = items.map((item) => {
        const row = new Map<string, string>();
        if (isPlainObject(item)) flattenInto(row, item, '');
        else row.set('value', csvText(item));
        for (const column of row.keys()) columnSet.add(column);
        return row;
    });
    const columns = [...columnSet];
    const lines = [columns.map(csvCell).join(',')];
    for (const row of rows) lines.push(columns.map((c) => csvCell(row.get(c) ?? '')).join(','));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
