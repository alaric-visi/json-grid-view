import { JsonParseError, lineColumn, parseJson, toParseError } from './parse';
import { JsonValue, isPlainObject } from './types';

const JSON_LD_SCRIPT = /<script\b[^>]*\btype\s*=\s*["']?\s*application\/ld\+json\b[^>]*>([\s\S]*?)<\/script\s*>/gi;

export interface JsonLdBlock {
    /** 1-based position of the block in the page. */
    index: number;
    value?: JsonValue;
    error?: JsonParseError;
    /** Where the error is in the page source (not just inside the block). */
    errorLine?: number;
    errorColumn?: number;
    /** The schema.org types the block declares, e.g. ["Product", "BreadcrumbList"]. */
    types: string[];
}

export function countJsonLdBlocks(text: string): number {
    if (!/application\/ld\+json/i.test(text)) return 0;
    return text.match(JSON_LD_SCRIPT)?.length ?? 0;
}

function typesOf(value: JsonValue): string[] {
    const types: string[] = [];
    const add = (node: JsonValue) => {
        if (!isPlainObject(node)) return;
        const t = node['@type'];
        if (typeof t === 'string') types.push(t);
        else if (Array.isArray(t)) t.forEach((x) => typeof x === 'string' && types.push(x));
    };
    const visitTop = (node: JsonValue) => {
        if (Array.isArray(node)) node.forEach(visitTop);
        else if (isPlainObject(node)) {
            add(node);
            const graph = node['@graph'];
            if (Array.isArray(graph)) graph.forEach(add);
        }
    };
    visitTop(value);
    return [...new Set(types)];
}

/** Strips whitespace, HTML comment and CDATA wrappers, counting what was cut from the start. */
function unwrapScript(source: string): { body: string; skipped: number } {
    const lead = /^\s*(?:<!--)?\s*(?:(?:\/\/\s*)?<!\[CDATA\[)?/.exec(source)![0].length;
    const body = source
        .slice(lead)
        .replace(/\s*-->\s*$/, '')
        .replace(/\s*(\/\/\s*)?\]\]>\s*$/, '')
        .trimEnd();
    return { body, skipped: lead };
}

/** Pulls every <script type="application/ld+json"> block out of an HTML page. */
export function extractJsonLd(html: string): JsonLdBlock[] {
    const blocks: JsonLdBlock[] = [];
    for (const match of html.matchAll(JSON_LD_SCRIPT)) {
        const { body, skipped } = unwrapScript(match[1]);
        // Where the JSON starts in the page, so errors can point at the page source.
        const offset = match.index + match[0].indexOf('>') + 1 + skipped;
        const index = blocks.length + 1;
        try {
            const value = parseJson(body);
            blocks.push({ index, value, types: typesOf(value) });
        } catch (e) {
            const error = toParseError(e, body);
            const at = lineColumn(html, offset + error.position);
            blocks.push({ index, error, errorLine: at.line, errorColumn: at.column, types: [] });
        }
    }
    return blocks;
}
