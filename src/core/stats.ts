
import { JsonValue, isPlainObject } from './types';

export interface JsonStats {
    values: number;
    maxDepth: number;
}

export function computeStats(root: JsonValue): JsonStats {
    let values = 0;
    let maxDepth = 0;
    const stack: [JsonValue, number][] = [[root, 0]];
    while (stack.length) {
        const [v, depth] = stack.pop()!;
        values++;
        if (depth > maxDepth) maxDepth = depth;
        if (Array.isArray(v)) {
            for (const child of v) stack.push([child, depth + 1]);
        } else if (isPlainObject(v)) {
            for (const key of Object.keys(v)) stack.push([v[key], depth + 1]);
        }
    }
    return { values, maxDepth };
}

/** Size in bytes when saved as UTF-8, without allocating an encoded copy. */
export function utf8Length(text: string): number {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        if (c < 0x80) bytes += 1;
        else if (c < 0x800) bytes += 2;
        else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; }
        else bytes += 3;
    }
    return bytes;
}
