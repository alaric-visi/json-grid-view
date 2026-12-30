import { JsonArray, JsonObject, isContainer, isPlainObject, primitiveText } from '../core';

const NAMING_KEYS = ['name', 'title', 'headline', '@id'];

function previewOfList(list: JsonArray): string {
    const types = new Set<string>();
    const values: string[] = [];
    for (const item of list) {
        if (isPlainObject(item)) {
            if (typeof item['@type'] === 'string') types.add(item['@type']);
        } else if (!isContainer(item)) {
            values.push(primitiveText(item));
        }
    }
    return (types.size ? [...types] : values).join(', ');
}

function previewOfObject(object: JsonObject): string {
    const type = object['@type'];
    if (typeof type === 'string') return type;
    if (Array.isArray(type)) return type.filter((t) => typeof t === 'string').join(', ');
    const named = NAMING_KEYS.map((key) => object[key]).find((v) => typeof v === 'string' && v);
    return named ? String(named) : Object.keys(object).join(', ');
}

/** Short summary shown next to a node, e.g. its schema.org @type. */
export function previewOf(value: JsonObject | JsonArray): string {
    return Array.isArray(value) ? previewOfList(value) : previewOfObject(value);
}
