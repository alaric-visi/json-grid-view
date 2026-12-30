
import { JsonPath, JsonValue, hasOwn, isPlainObject } from './types';

export type PathFormat = 'js' | 'jsonpath' | 'jq';

interface PathSyntax {
    label: string;
    root: string;
    /** Keys that can be written as .key without quoting. */
    identifier: RegExp;
    quoteKey: (key: string) => string;
}

const JS_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const PATH_SYNTAX: Record<PathFormat, PathSyntax> = {
    js: {
        label: 'JavaScript',
        root: 'data',
        identifier: JS_IDENTIFIER,
        quoteKey: (key) => `[${JSON.stringify(key)}]`,
    },
    jsonpath: {
        label: 'JSONPath',
        root: '$',
        identifier: JS_IDENTIFIER,
        quoteKey: (key) => `['${key.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`,
    },
    jq: {
        label: 'jq',
        root: '',
        identifier: /^[A-Za-z_][A-Za-z0-9_]*$/,
        quoteKey: (key) => `.${JSON.stringify(key)}`,
    },
};

export const PATH_FORMATS = Object.keys(PATH_SYNTAX) as PathFormat[];

export const pathFormatLabel = (format: PathFormat): string => PATH_SYNTAX[format].label;

export function isPathFormat(value: string | null): value is PathFormat {
    return value !== null && hasOwn(PATH_SYNTAX, value);
}

/** Formats a path, e.g. data["@graph"][2].offers.price or $['@graph'][2].offers.price */
export function formatPath(path: JsonPath, format: PathFormat, rootName?: string): string {
    const { root, identifier, quoteKey } = PATH_SYNTAX[format];
    const start = format === 'js' ? rootName ?? root : root;
    const text = path.reduce<string>((out, segment) => {
        if (typeof segment === 'number') return `${out}[${segment}]`;
        return out + (identifier.test(segment) ? `.${segment}` : quoteKey(segment));
    }, start);
    // jq has no root name, so a path that is empty or starts with an index needs the leading dot.
    return format === 'jq' && !text.startsWith('.') ? `.${text}` : text;
}

/** Returns the value at a path, or undefined if the path no longer exists. */
export function getAtPath(root: JsonValue, path: JsonPath): JsonValue | undefined {
    let current: JsonValue | undefined = root;
    for (const segment of path) {
        if (Array.isArray(current) && typeof segment === 'number') {
            current = current[segment];
        } else if (isPlainObject(current) && typeof segment === 'string' && hasOwn(current, segment)) {
            current = current[segment];
        } else {
            return undefined;
        }
    }
    return current;
}
