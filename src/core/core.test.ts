import { describe, expect, it } from 'vitest';
import {
    JsonParseError,
    LosslessNumber,
    describeTimestamp,
    extractJsonLd,
    findMatches,
    formatPath,
    getAtPath,
    parseJson,
    parseJsonLines,
    stringifyJson,
    toCsv,
    utf8Length,
} from './index';

function errorOf(text: string): JsonParseError {
    try {
        parseJson(text);
    } catch (e) {
        if (e instanceof JsonParseError) return e;
        throw e;
    }
    throw new Error('expected a parse error');
}

describe('parseJson', () => {
    it('matches JSON.parse for ordinary documents', () => {
        const text = '{"a":[1,2.5,-3e2,true,false,null,"x\\n\\u00e9"],"b":{}}';
        expect(parseJson(text)).toEqual(JSON.parse(text));
    });

    it('keeps big integers exactly, and round-trips them through stringify', () => {
        const text = '{"id":1234567890123456789,"small":42}';
        const value = parseJson(text) as Record<string, unknown>;
        expect(value.id).toBeInstanceOf(LosslessNumber);
        expect((value.id as LosslessNumber).raw).toBe('1234567890123456789');
        expect(value.small).toBe(42);
        expect(stringifyJson(value as never, 0)).toBe(text);
        expect(JSON.stringify(JSON.parse(text))).not.toBe(text); // the bug being fixed
    });

    it('keeps long decimals as numbers when a double reproduces them exactly', () => {
        const value = parseJson('{"ctr":0.04517543859649123,"long":0.12345678901234567890}') as Record<string, unknown>;
        expect(value.ctr).toBe(0.04517543859649123);
        expect(value.long).toBeInstanceOf(LosslessNumber);
    });

    it('keeps out-of-range numbers', () => {
        const value = parseJson('[1e400]') as unknown[];
        expect((value[0] as LosslessNumber).raw).toBe('1e400');
    });

    it('stores __proto__ as data, not as the prototype', () => {
        const value = parseJson('{"__proto__":{"polluted":1},"x":1234567890123456789}') as Record<string, unknown>;
        expect(Object.keys(value)).toEqual(['__proto__', 'x']);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
        expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
    });

    it('accepts a byte order mark', () => {
        expect(parseJson('\uFEFF{"a":1}')).toEqual({ a: 1 });
    });

    it.each([
        ['{"a":1,}', 'Trailing comma before "}"', 1, 8],
        ['[1,2,]', 'Trailing comma before "]"', 1, 6],
        ["{'a':1}", 'Property names must use double quotes', 1, 2],
        ['{"a":1 "b":2}', 'Missing comma between properties', 1, 8],
        ['{\n  "a": [1, 2\n}', 'Expected a comma or "]"', 3, 1],
        ['{"a": "unterminated', 'Unterminated string', 1, 7],
        ['{"a": 1} // note', 'Comments are not allowed', 1, 10],
        ['{"a": undefined}', '"undefined" is not valid in JSON', 1, 7],
        ['{"a": hello}', 'Unexpected word "hello"', 1, 7],
        ['{"a": 01}', 'leading zero', 1, 7],
        ['{"a": 1}{"b": 2}', 'after the end of the JSON', 1, 9],
        ['{"a": [1, 2', 'A "]" is missing to close the one opened at line 1, column 7', 1, 12],
    ])('explains %j', (text, reason, line, column) => {
        const error = errorOf(text);
        expect(error.reason).toContain(reason);
        expect([error.line, error.column]).toEqual([line, column]);
    });
});

describe('stringifyJson', () => {
    it('matches JSON.stringify formatting', () => {
        const value = { a: [1, { b: 'x"y' }, []], c: {}, d: null, e: -0, f: 1e21 };
        expect(stringifyJson(value, 2)).toBe(JSON.stringify(value, null, 2));
        expect(stringifyJson(value, 0)).toBe(JSON.stringify(value));
    });
});

describe('paths', () => {
    const path = ['@graph', 2, 'offers', 'price'];

    it('formats JavaScript, JSONPath and jq', () => {
        expect(formatPath(path, 'js')).toBe('data["@graph"][2].offers.price');
        expect(formatPath(path, 'jsonpath')).toBe("$['@graph'][2].offers.price");
        expect(formatPath(path, 'jq')).toBe('."@graph"[2].offers.price');
        expect(formatPath([0, 'data'], 'jq')).toBe('.[0].data');
        expect(formatPath([], 'jq')).toBe('.');
        expect(formatPath(["it's"], 'jsonpath')).toBe("$['it\\'s']");
    });

    it('reads values by path without touching the prototype', () => {
        const data = { a: [{ b: 1 }] };
        expect(getAtPath(data, ['a', 0, 'b'])).toBe(1);
        expect(getAtPath(data, ['a', 1])).toBeUndefined();
        expect(getAtPath(data, ['constructor'])).toBeUndefined();
    });
});

describe('findMatches', () => {
    it('finds keys and values in document order, case-insensitively', () => {
        const data = { Product: { name: 'Tent', sku: 'TENT-1' }, tents: 2 };
        expect(findMatches(data, 'tent').matches).toEqual([
            { path: ['Product', 'name'], kind: 'value' },
            { path: ['Product', 'sku'], kind: 'value' },
            { path: ['tents'], kind: 'key' },
        ]);
    });

    it('stops at the limit', () => {
        const result = findMatches(Array.from({ length: 50 }, () => 'x'), 'x', 10);
        expect(result.matches).toHaveLength(10);
        expect(result.truncated).toBe(true);
    });
});

describe('toCsv', () => {
    it('flattens Search Console rows into spreadsheet columns', () => {
        const csv = toCsv([
            { keys: ['json ld', 'https://example.com/a'], clicks: 3, ctr: 0.5 },
            { keys: ['schema, "markup"', 'https://example.com/b'], clicks: 0, extra: { x: 1 } },
        ]);
        expect(csv.startsWith('\uFEFF')).toBe(true);
        expect(csv.slice(1).split('\r\n')).toEqual([
            'keys[0],keys[1],clicks,ctr,extra.x',
            'json ld,https://example.com/a,3,0.5,',
            '"schema, ""markup""",https://example.com/b,0,,1',
            '',
        ]);
    });

    it('stops spreadsheet formulas from running', () => {
        const csv = toCsv([{ a: '=HYPERLINK("x")', b: '+44 20 7946 0000', c: '-5' }]);
        expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
        expect(csv).toContain("'+44 20 7946 0000");
        expect(csv).toContain(',-5');
    });
});

describe('extractJsonLd', () => {
    const html = [
        '<html><head>',
        '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article"}</script>',
        "<script type='application/ld+json'>",
        '//<![CDATA[',
        '{"@graph":[{"@type":"WebSite"},{"@type":"Organization"}]}',
        '//]]>',
        '</script>',
        '<script type="application/ld+json">',
        '{',
        '  "@type": "Product",',
        '}',
        '</script>',
        '<script type="text/javascript">var x = 1;</script>',
        '</head></html>',
    ].join('\n');

    it('extracts each block, its types, and where broken blocks fail in the page', () => {
        const blocks = extractJsonLd(html);
        expect(blocks).toHaveLength(3);
        expect(blocks[0].types).toEqual(['Article']);
        expect(blocks[1].types).toEqual(['WebSite', 'Organization']);
        expect(blocks[2].error?.reason).toContain('Trailing comma');
        expect([blocks[2].errorLine, blocks[2].errorColumn]).toEqual([11, 1]);
    });
});

describe('parseJsonLines', () => {
    it('reads one record per line', () => {
        expect(parseJsonLines('{"a":1}\n{"a":2}\n\n')).toEqual([{ a: 1 }, { a: 2 }]);
    });

    it('rejects ordinary multi-line JSON', () => {
        expect(parseJsonLines('{\n"a": 1\n}')).toBeNull();
    });
});

describe('describeTimestamp', () => {
    it('reads seconds, milliseconds and microseconds under time-like keys', () => {
        expect(describeTimestamp('created', 1750562079)).toBe('2025-06-22 03:14:39 UTC');
        expect(describeTimestamp('updatedAt', 1750562079000)).toBe('2025-06-22 03:14:39 UTC');
        expect(describeTimestamp('event_timestamp', 1750562079000000)).toBe('2025-06-22 03:14:39 UTC');
    });

    it('ignores IDs and other numbers', () => {
        expect(describeTimestamp('id', 1750562079)).toBeNull();
        expect(describeTimestamp('format', 1750562079)).toBeNull();
        expect(describeTimestamp('created', 42)).toBeNull();
    });
});

describe('utf8Length', () => {
    it('counts bytes', () => {
        expect(utf8Length('aé€😀')).toBe(new TextEncoder().encode('aé€😀').length);
    });
});

describe('nesting limit', () => {
    const nested = (depth: number) => '['.repeat(depth) + ']'.repeat(depth);

    it('rejects documents too deep to search or stringify, instead of overflowing the stack', () => {
        expect(() => parseJson(nested(2001))).toThrow(/more than 2000 levels deep/);
        expect(() => parseJson(nested(20000))).toThrow(JsonParseError);
    });

    it('allows the limit itself, and ignores brackets inside strings', () => {
        expect(stringifyJson(parseJson(nested(2000)), 0)).toBe(nested(2000));
        const text = JSON.stringify({ a: '\\"' + '['.repeat(5000) });
        expect(parseJson(text)).toEqual(JSON.parse(text));
    });
});
