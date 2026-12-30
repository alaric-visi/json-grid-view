/** Turns page source, JSON Lines and files into a JSON document, with notes on what happened. */
import {
    JsonArray,
    JsonLdBlock,
    countJsonLdBlocks,
    extractJsonLd,
    formatBytes,
    parseJsonLines,
    plural,
    stringifyJson,
} from '../../core';

const MAX_FILE_MB = 50;
export const ACCEPTED_FILES =
    '.json,.jsonld,.jsonl,.ndjson,.txt,.html,.htm,application/json,application/ld+json,text/html,text/plain';

export interface NoticeLine {
    text: string;
    tone: 'info' | 'warning';
}

export type ImportResult =
    | { ok: false; reason: string }
    | {
        ok: true;
        /** The new document, or null when there was nothing usable to load. */
        text: string | null;
        /** Lines to keep on screen until dismissed. */
        notice?: NoticeLine[];
        /** A short confirmation. */
        message?: string;
    };

const failed = (reason: string): ImportResult => ({ ok: false, reason });

/** Textareas store line breaks as \n; matching that keeps error positions accurate. */
export const normaliseLineBreaks = (text: string): string => text.replace(/\r\n?/g, '\n');

function extractedLine(valid: JsonLdBlock[], sourceName?: string): NoticeLine {
    const types = [...new Set(valid.flatMap((block) => block.types))];
    const from = sourceName ? ` from ${sourceName}` : '';
    const list = types.length ? `: ${types.join(', ')}` : '';
    return { tone: 'info', text: `Extracted ${plural(valid.length, 'JSON-LD block')}${from}${list}.` };
}

function brokenLine(block: JsonLdBlock, total: number, hasValid: boolean): NoticeLine {
    const consequence = hasValid ? ', so it was left out' : '';
    return {
        tone: 'warning',
        text: `Block ${block.index} of ${total} is not valid JSON${consequence}. ${block.error!.reason} (line ${block.errorLine}, column ${block.errorColumn} of the page source).`,
    };
}

export function importJsonLd(html: string, sourceName?: string): ImportResult {
    const blocks = extractJsonLd(html);
    if (blocks.length === 0) {
        return failed('No JSON-LD found. It lives in <script type="application/ld+json"> tags in the page source.');
    }
    const broken = blocks.filter((block) => block.error);
    const valid = blocks.filter((block) => !block.error);
    const values = valid.map((block) => block.value!);
    return {
        ok: true,
        text: values.length ? stringifyJson(values.length === 1 ? values[0] : values) : null,
        notice: [
            ...(valid.length ? [extractedLine(valid, sourceName)] : []),
            ...broken.map((block) => brokenLine(block, blocks.length, valid.length > 0)),
        ],
    };
}

export function importJsonLines(records: JsonArray, fileName?: string): ImportResult {
    const converted = `onverted ${plural(records.length, 'JSON line')} into a list.`;
    return {
        ok: true,
        text: stringifyJson(records),
        notice: [{ tone: 'info', text: fileName ? `Opened ${fileName} and c${converted}` : `C${converted}` }],
    };
}

export async function importFile(file: File): Promise<ImportResult> {
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
        return failed(`${file.name} is ${formatBytes(file.size)}. Files over ${MAX_FILE_MB} MB are too large to open in the browser.`);
    }
    let text: string;
    try {
        text = normaliseLineBreaks(await file.text());
    } catch {
        return failed(`Couldn't read ${file.name}.`);
    }

    const isHtml = /\.html?$/i.test(file.name) || file.type === 'text/html';
    if (isHtml && countJsonLdBlocks(text)) return importJsonLd(text, file.name);

    const records = /\.(jsonl|ndjson)$/i.test(file.name) ? parseJsonLines(text) : null;
    if (records) return importJsonLines(records, file.name);

    return { ok: true, text, message: `Opened ${file.name} (${formatBytes(file.size)})` };
}
