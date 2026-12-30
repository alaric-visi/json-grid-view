import { JsonArray, JsonObject, JsonValue, LosslessNumber } from './types';

export function lineColumn(text: string, position: number): { line: number; column: number } {
    let line = 1;
    let lineStart = 0;
    const end = Math.min(position, text.length);
    for (let i = 0; i < end; i++) {
        if (text.charCodeAt(i) === 10) {
            line++;
            lineStart = i + 1;
        }
    }
    return { line, column: end - lineStart + 1 };
}

export class JsonParseError extends Error {
    /** The problem, without the location. */
    readonly reason: string;
    /** Character offset into the parsed text. */
    readonly position: number;
    readonly line: number;
    readonly column: number;

    constructor(reason: string, text: string, position: number) {
        const { line, column } = lineColumn(text, position);
        super(`${reason} (line ${line}, column ${column})`);
        this.name = 'JsonParseError';
        this.reason = reason;
        this.position = position;
        this.line = line;
        this.column = column;
    }
}

const MAX_DEPTH = 2000;

// Native JSON.parse is much faster, so it is used unless the text contains a
// long run of digits or a 3-digit exponent: the only places precision can be lost.
// False positives (long digit runs inside strings) only cost speed.
const MAY_LOSE_PRECISION = /[0-9][0-9.]{15}|[eE][+-]?[0-9]{3}/;

function isDigit(code: number): boolean {
    return code >= 48 && code <= 57;
}

function toNumber(raw: string, isInteger: boolean): number | LosslessNumber {
    const n = Number(raw);
    if (!Number.isFinite(n)) return new LosslessNumber(raw);
    if (isInteger) return Number.isSafeInteger(n) ? n : new LosslessNumber(raw);
    const significant = raw.replace(/^-/, '').split(/[eE]/)[0].replace('.', '').replace(/^0+/, '');
    // Long decimals that a double still reproduces exactly (typical CTRs) stay plain numbers.
    if (significant.length > 15 && String(n) !== raw) return new LosslessNumber(raw);
    return n;
}

function setProperty(obj: JsonObject, key: string, value: JsonValue): void {
    if (key === '__proto__') {
        // Plain assignment would change the object's prototype instead of storing data.
        Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
    } else {
        obj[key] = value;
    }
}

class Parser {
    private pos = 0;
    private depth = 0;
    private readonly text: string;

    constructor(text: string) {
        this.text = text;
    }

    parse(): JsonValue {
        if (this.text.charCodeAt(0) === 0xfeff) this.pos = 1; // byte order mark from some editors
        this.skipWhitespace();
        if (this.pos >= this.text.length) this.fail('The input is empty');
        const value = this.parseValue();
        this.skipWhitespace();
        if (this.pos < this.text.length) {
            this.fail(`Unexpected ${this.describe(this.pos)} after the end of the JSON. Check for a missing comma, an extra closing bracket, or two documents pasted together`);
        }
        return value;
    }

    private fail(reason: string, at: number = this.pos): never {
        throw new JsonParseError(reason, this.text, at);
    }

    private describe(at: number): string {
        if (at >= this.text.length) return 'end of input';
        return `character "${this.text[at]}"`;
    }

    private skipWhitespace(): void {
        const t = this.text;
        for (;;) {
            const c = t.charCodeAt(this.pos);
            if (c === 32 || c === 10 || c === 13 || c === 9) {
                this.pos++;
            } else if (c === 47 && (t.charCodeAt(this.pos + 1) === 47 || t.charCodeAt(this.pos + 1) === 42)) {
                this.fail('Comments are not allowed in JSON. Remove the // or /* */ comment');
            } else {
                return;
            }
        }
    }

    private enter(at: number): void {
        this.depth++;
        if (this.depth > MAX_DEPTH) this.fail(`The JSON is nested more than ${MAX_DEPTH} levels deep, which is too deep to display`, at);
    }

    private parseValue(): JsonValue {
        const c = this.text.charCodeAt(this.pos);
        switch (c) {
            case 123: return this.parseObject(); // {
            case 91: return this.parseArray(); // [
            case 34: return this.parseString(); // "
            case 39: return this.fail('Strings must use double quotes, not single quotes'); // '
        }
        if (c === 45 || isDigit(c)) return this.parseNumber();
        if (Number.isNaN(c)) this.fail('Unexpected end of input. A value, bracket or brace is missing');

        const word = /^[A-Za-z_$][\w$]*/.exec(this.text.slice(this.pos, this.pos + 64))?.[0];
        if (word === 'true') { this.pos += 4; return true; }
        if (word === 'false') { this.pos += 5; return false; }
        if (word === 'null') { this.pos += 4; return null; }
        if (word === 'undefined' || word === 'NaN' || word === 'Infinity') {
            this.fail(`"${word}" is not valid in JSON. Use null or a number instead`);
        }
        if (word) this.fail(`Unexpected word "${word}". Text values must be wrapped in double quotes`);
        return this.fail(`Unexpected ${this.describe(this.pos)}`);
    }

    private parseObject(): JsonObject {
        const start = this.pos;
        this.enter(start);
        this.pos++;
        const obj: JsonObject = {};
        this.skipWhitespace();
        if (this.text.charCodeAt(this.pos) === 125) {
            this.pos++;
            this.depth--;
            return obj;
        }
        for (;;) {
            this.skipWhitespace();
            const c = this.text.charCodeAt(this.pos);
            if (c !== 34) {
                if (c === 125) this.fail('Trailing comma before "}". Remove the last comma in the object');
                if (c === 39) this.fail('Property names must use double quotes, not single quotes');
                if (Number.isNaN(c)) this.unclosed(start, '}');
                this.fail('Expected a property name in double quotes');
            }
            const key = this.parseString();
            this.skipWhitespace();
            if (this.text.charCodeAt(this.pos) !== 58) this.fail(`Expected ":" after the property name "${key}"`);
            this.pos++;
            this.skipWhitespace();
            setProperty(obj, key, this.parseValue());
            this.skipWhitespace();
            const next = this.text.charCodeAt(this.pos);
            if (next === 44) { this.pos++; continue; }
            if (next === 125) { this.pos++; break; }
            if (Number.isNaN(next)) this.unclosed(start, '}');
            if (next === 34) this.fail('Missing comma between properties');
            this.fail('Expected a comma or "}" after the property value');
        }
        this.depth--;
        return obj;
    }

    private parseArray(): JsonArray {
        const start = this.pos;
        this.enter(start);
        this.pos++;
        const arr: JsonArray = [];
        this.skipWhitespace();
        if (this.text.charCodeAt(this.pos) === 93) {
            this.pos++;
            this.depth--;
            return arr;
        }
        for (;;) {
            this.skipWhitespace();
            const c = this.text.charCodeAt(this.pos);
            if (c === 93) this.fail('Trailing comma before "]". Remove the last comma in the list');
            if (Number.isNaN(c)) this.unclosed(start, ']');
            arr.push(this.parseValue());
            this.skipWhitespace();
            const next = this.text.charCodeAt(this.pos);
            if (next === 44) { this.pos++; continue; }
            if (next === 93) { this.pos++; break; }
            if (Number.isNaN(next)) this.unclosed(start, ']');
            if (next === 34 || next === 123 || next === 91 || isDigit(next)) this.fail('Missing comma between list items');
            this.fail('Expected a comma or "]" after the list item');
        }
        this.depth--;
        return arr;
    }

    private unclosed(start: number, closer: string): never {
        const { line, column } = lineColumn(this.text, start);
        return this.fail(`Unexpected end of input. A "${closer}" is missing to close the one opened at line ${line}, column ${column}`);
    }

    private parseString(): string {
        const t = this.text;
        const start = this.pos;
        let i = start + 1;
        let chunkStart = i;
        let out = '';
        for (;;) {
            if (i >= t.length) this.fail('Unterminated string. A closing double quote is missing', start);
            const c = t.charCodeAt(i);
            if (c === 34) {
                out += t.slice(chunkStart, i);
                this.pos = i + 1;
                return out;
            }
            if (c === 92) {
                out += t.slice(chunkStart, i);
                const e = t.charCodeAt(i + 1);
                switch (e) {
                    case 34: out += '"'; break;
                    case 92: out += '\\'; break;
                    case 47: out += '/'; break;
                    case 98: out += '\b'; break;
                    case 102: out += '\f'; break;
                    case 110: out += '\n'; break;
                    case 114: out += '\r'; break;
                    case 116: out += '\t'; break;
                    case 117: {
                        const hex = t.slice(i + 2, i + 6);
                        if (!/^[0-9a-fA-F]{4}$/.test(hex)) this.fail('Invalid \\u escape. It needs exactly four hex digits', i);
                        out += String.fromCharCode(parseInt(hex, 16));
                        i += 4;
                        break;
                    }
                    default:
                        this.fail(`Invalid escape "\\${t[i + 1] ?? ''}" in a string. Use \\\\ for a literal backslash`, i);
                }
                i += 2;
                chunkStart = i;
                continue;
            }
            if (c < 0x20) {
                this.fail(c === 10 || c === 13
                    ? 'Line break inside a string. Close the string, or write the line break as \\n'
                    : 'Control character inside a string. Tabs must be written as \\t', i);
            }
            i++;
        }
    }

    private parseNumber(): number | LosslessNumber {
        const t = this.text;
        const start = this.pos;
        let i = start;
        if (t.charCodeAt(i) === 45) i++;
        if (t.charCodeAt(i) === 48) {
            i++;
            if (isDigit(t.charCodeAt(i))) this.fail('Numbers cannot start with a leading zero', start);
        } else if (isDigit(t.charCodeAt(i))) {
            while (isDigit(t.charCodeAt(i))) i++;
        } else {
            this.fail('Expected a digit after "-"', i);
        }
        let isInteger = true;
        if (t.charCodeAt(i) === 46) {
            isInteger = false;
            i++;
            if (!isDigit(t.charCodeAt(i))) this.fail('Expected a digit after the decimal point', i);
            while (isDigit(t.charCodeAt(i))) i++;
        }
        const e = t.charCodeAt(i);
        if (e === 101 || e === 69) {
            isInteger = false;
            i++;
            const sign = t.charCodeAt(i);
            if (sign === 43 || sign === 45) i++;
            if (!isDigit(t.charCodeAt(i))) this.fail('Expected a digit in the exponent', i);
            while (isDigit(t.charCodeAt(i))) i++;
        }
        this.pos = i;
        return toNumber(t.slice(start, i), isInteger);
    }
}

/**
 * JSON.parse accepts any depth, but the grid, search and stringify recurse, so
 * text nested past MAX_DEPTH goes to the parser below, which reports it.
 */
function isTooDeep(text: string): boolean {
    let depth = 0;
    let inString = false;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        if (inString) {
            if (c === 92) i++; // skip the escaped character
            else if (c === 34) inString = false;
        } else if (c === 34) inString = true;
        else if (c === 91 || c === 123) {
            if (++depth > MAX_DEPTH) return true;
        } else if (c === 93 || c === 125) depth--;
    }
    return false;
}

/** Any thrown value as a JsonParseError, so callers only handle one kind. */
export function toParseError(e: unknown, text: string): JsonParseError {
    if (e instanceof JsonParseError) return e;
    return new JsonParseError(e instanceof Error ? e.message : 'Invalid JSON', text, 0);
}

/**
 * Parses JSON without losing precision on large numbers, and throws a
 * JsonParseError with a readable reason and line/column on failure.
 */
export function parseJson(text: string): JsonValue {
    if (!MAY_LOSE_PRECISION.test(text) && !isTooDeep(text)) {
        try {
            return JSON.parse(text) as JsonValue;
        } catch {
            // Fall through: the parser below produces a readable error with a location.
        }
    }
    return new Parser(text).parse();
}
