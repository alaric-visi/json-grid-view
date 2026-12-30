import { JsonPath, JsonValue, LosslessNumber, isPlainObject } from './types';

export interface SearchMatch {
    path: JsonPath;
    kind: 'key' | 'value';
}

export function primitiveText(value: JsonValue): string {
    if (value === null) return 'null';
    if (value instanceof LosslessNumber) return value.raw;
    return String(value);
}

/** Case-insensitive search of keys and primitive values, in document order. */
export function findMatches(root: JsonValue, query: string, limit = 2000): { matches: SearchMatch[]; truncated: boolean } {
    const q = query.trim().toLowerCase();
    const matches: SearchMatch[] = [];
    if (!q) return { matches, truncated: false };

    const path: JsonPath = [];
    let truncated = false;

    const visit = (v: JsonValue): void => {
        if (truncated) return;
        if (Array.isArray(v)) {
            for (let i = 0; i < v.length && !truncated; i++) {
                path.push(i);
                visit(v[i]);
                path.pop();
            }
        } else if (isPlainObject(v)) {
            for (const key of Object.keys(v)) {
                if (truncated) return;
                path.push(key);
                if (key.toLowerCase().includes(q)) add('key');
                visit(v[key]);
                path.pop();
            }
        } else if (primitiveText(v).toLowerCase().includes(q)) {
            add('value');
        }
    };

    const add = (kind: SearchMatch['kind']): void => {
        if (matches.length >= limit) {
            truncated = true;
            return;
        }
        matches.push({ path: path.slice(), kind });
    };

    visit(root);
    return { matches, truncated };
}
