// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { importFile, importJsonLd } from './importers';

const file = (name: string, text: string) => new File([text], name);
const block = (json: string) => `<script type="application/ld+json">${json}</script>`;

describe('importJsonLd', () => {
    it('loads a single block as itself, and several as a list', () => {
        expect(importJsonLd(block('{"@type":"A"}'))).toMatchObject({ text: '{\n  "@type": "A"\n}' });
        expect(importJsonLd(block('1') + block('2'))).toMatchObject({ text: '[\n  1,\n  2\n]' });
    });

    it('treats a block holding null as valid', () => {
        expect(importJsonLd(block('null'))).toMatchObject({ ok: true, text: 'null' });
    });

    it('changes nothing in the editor when every block is broken', () => {
        const result = importJsonLd(block('{'));
        expect(result).toMatchObject({ ok: true, text: null });
        expect(result.ok && result.notice?.map((line) => line.tone)).toEqual(['warning']);
    });

    it('fails with a reason when there are no blocks', () => {
        expect(importJsonLd('<p>hi</p>').ok).toBe(false);
    });
});

describe('importFile', () => {
    it('picks the importer from the file type', async () => {
        expect(await importFile(file('page.html', block('{"@type":"A"}')))).toMatchObject({ text: '{\n  "@type": "A"\n}' });
        expect(await importFile(file('log.ndjson', '1\n2'))).toMatchObject({ text: '[\n  1,\n  2\n]' });
        expect(await importFile(file('data.json', '{\r\n}'))).toMatchObject({ text: '{\n}', message: 'Opened data.json (4 bytes)' });
    });
});
