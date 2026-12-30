
/** The JSON data model and its type guards. */

/**
 * A number that cannot be stored in a JavaScript number without changing it
 * (integers above 2^53, more than 15 significant digits, or out of range).
 * The original text is kept so the grid, Prettify, Minify and Copy show it exactly.
 */
export class LosslessNumber {
    readonly raw: string;

    constructor(raw: string) {
        this.raw = raw;
    }

    toString(): string {
        return this.raw;
    }

    valueOf(): number {
        return Number(this.raw);
    }
}

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | LosslessNumber | JsonObject | JsonArray;
export interface JsonObject { [key: string]: JsonValue }
export type JsonArray = JsonValue[];
export type JsonPath = (string | number)[];

export function isContainer(value: JsonValue | undefined): value is JsonObject | JsonArray {
    return value !== null && typeof value === 'object' && !(value instanceof LosslessNumber);
}

export function isPlainObject(value: JsonValue | undefined): value is JsonObject {
    return isContainer(value) && !Array.isArray(value);
}

export function hasOwn(obj: object, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(obj, key);
}
