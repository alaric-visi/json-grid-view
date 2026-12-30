
import { parseJson } from './parse';
import { JsonArray } from './types';

// JSON Lines: BigQuery and GA4 exports, log files.

/** Returns the records if every non-empty line is a JSON value, otherwise null. */
export function parseJsonLines(text: string): JsonArray | null {
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2) return null;
    const records: JsonArray = [];
    for (const line of lines) {
        try {
            records.push(parseJson(line));
        } catch {
            return null;
        }
    }
    return records;
}
