import { JsonPath, JsonValue, LosslessNumber, describeTimestamp } from '../core';
import { el, externalLink } from './dom';

const URL_PATTERN = /^https?:\/\/[^\s"<>]+$/i;
const MAX_URL_LENGTH = 2048;
const SCHEMA_TYPE_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/;

export interface RenderedPrimitive {
    node: HTMLElement;
    /** Extra text beside the value, e.g. a timestamp as a date. */
    annotation: string | null;
}

/** The key a value belongs to: list items belong to the key that holds the list. */
function ownerKey(path: JsonPath): string | number | undefined {
    const last = path.at(-1);
    return typeof last === 'number' ? path.at(-2) : last;
}

function renderString(value: string, path: JsonPath): HTMLElement {
    if (value === '') {
        const empty = el('span', 'jg-value jg-string jg-empty', '""');
        empty.title = 'Empty string';
        return empty;
    }
    if (ownerKey(path) === '@type' && SCHEMA_TYPE_PATTERN.test(value)) {
        return externalLink(value, `https://schema.org/${value}`, `Open ${value} on schema.org`, 'jg-value jg-string jg-link jg-schema-type');
    }
    if (value.length < MAX_URL_LENGTH && URL_PATTERN.test(value)) {
        return externalLink(value, value, 'Open in a new tab', 'jg-value jg-string jg-link');
    }
    return el('span', 'jg-value jg-string', value);
}

function renderExactNumber(value: LosslessNumber): HTMLElement {
    const node = el('span', 'jg-value jg-number jg-exact', value.raw);
    node.title = 'Shown exactly as written. JavaScript would round this number, so it is kept as text.';
    return node;
}

/** Builds the element for a value that isn't an object or list. */
export function renderPrimitive(value: JsonValue, path: JsonPath): RenderedPrimitive {
    if (typeof value === 'number') {
        return { node: el('span', 'jg-value jg-number', String(value)), annotation: describeTimestamp(path.at(-1), value) };
    }
    if (typeof value === 'string') return { node: renderString(value, path), annotation: null };
    if (value instanceof LosslessNumber) return { node: renderExactNumber(value), annotation: null };
    if (typeof value === 'boolean') return { node: el('span', 'jg-value jg-boolean', String(value)), annotation: null };
    return { node: el('span', 'jg-value jg-null', 'null'), annotation: null };
}
