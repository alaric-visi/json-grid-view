// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { JsonGridView } from './JsonGridView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const wait = (ms = 260) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector<T>(selector);
const textarea = () => $<HTMLTextAreaElement>('textarea')!;
const buttonNamed = (name: string) =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === name)!;

function typeInto(element: HTMLTextAreaElement | HTMLInputElement, value: string) {
    const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
}

async function mount(props: Parameters<typeof JsonGridView>[0] = {}) {
    await act(async () => {
        root.render(<JsonGridView {...props} />);
    });
    await wait();
}

beforeEach(() => {
    localStorage.clear();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
});

afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
});

describe('JsonGridView', () => {
    it('renders the JSON-LD sample into the grid with schema.org links', async () => {
        await mount();
        expect($('.json-grid-container .jg-toggle')).not.toBeNull();
        expect(host.textContent).toContain('3 items');
        expect(host.textContent).toMatch(/\d+ values, \d+ levels deep/);
        const preview = Array.from(host.querySelectorAll('.jg-preview')).map((p) => p.textContent);
        expect(preview).toContain('Organization, BreadcrumbList, Product');
    });

    it('shows parse errors with a location, and keeps the last valid grid marked as out of date', async () => {
        await mount();
        await act(async () => typeInto(textarea(), '{\n  "a": 1,\n}'));
        await wait();
        expect(host.textContent).toContain('Trailing comma before "}"');
        expect(host.textContent).toContain('Line 3, column 1');
        expect(host.textContent).toContain('Showing the last valid version');
        expect($('.json-grid-container .jg-toggle')).not.toBeNull();
    });

    it('extracts JSON-LD from page source and reports the broken block', async () => {
        await mount();
        const select = $<HTMLSelectElement>('select[aria-label="Load a sample"]')!;
        await act(async () => {
            select.value = 'html';
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await wait();
        expect(host.textContent).toContain('Extracted 2 JSON-LD blocks from sample HTML: Article, BreadcrumbList.');
        expect(host.textContent).toMatch(/Block 3 of 3 is not valid JSON, so it was left out\. Trailing comma before "}"\. Remove the last comma in the object \(line 36, column 3 of the page source\)/);
        expect(JSON.parse(textarea().value)).toHaveLength(2);
        expect($('.json-grid-container .jg-toggle')).not.toBeNull();
    });

    it('turns Search Console rows into a table and searches it', async () => {
        await mount();
        const select = $<HTMLSelectElement>('select[aria-label="Load a sample"]')!;
        await act(async () => {
            select.value = 'gsc';
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await wait();
        expect($('.jg-data-table')).not.toBeNull();

        await act(async () => typeInto($<HTMLInputElement>('input[type="search"]')!, 'microdata'));
        await wait(300);
        expect(host.textContent).toContain('1 of 2');
        expect(host.querySelectorAll('.jg-match')).toHaveLength(2);
        expect(host.querySelectorAll('.jg-match-active')).toHaveLength(1);
    });

    it('shows and formats the path of a selected value', async () => {
        await mount();
        const name = Array.from(host.querySelectorAll<HTMLElement>('[data-jg-value]')).find((e) => e.textContent === 'Example Outdoor Co.')!;
        await act(async () => name.click());
        const code = () => $('code:not(.language-json)')!.textContent;
        expect(code()).toBe('data["@graph"][0].name');
        await act(async () => buttonNamed('JSONPath').click());
        expect(code()).toBe("$['@graph'][0].name");
        await act(async () => buttonNamed('jq').click());
        expect(code()).toBe('."@graph"[0].name');
        expect(localStorage.getItem('json-grid-view:pathFormat')).toBe('jq');
    });

    it('prettifies without rounding big numbers', async () => {
        await mount();
        await act(async () => typeInto(textarea(), '{"id":1234567890123456789,"n":[1,2]}'));
        await wait();
        await act(async () => buttonNamed('Prettify').click());
        expect(textarea().value).toBe('{\n  "id": 1234567890123456789,\n  "n": [\n    1,\n    2\n  ]\n}');
        await act(async () => buttonNamed('Minify').click());
        expect(textarea().value).toBe('{"id":1234567890123456789,"n":[1,2]}');
    });

    it('converts JSON Lines', async () => {
        await mount();
        await act(async () => typeInto(textarea(), '{"event":"page_view"}\n{"event":"scroll"}\n'));
        await wait();
        await act(async () => buttonNamed('Convert to a list').click());
        await wait();
        expect(JSON.parse(textarea().value)).toEqual([{ event: 'page_view' }, { event: 'scroll' }]);
    });

    it('remembers the input between visits, and can hide the back link', async () => {
        await mount({ backHref: null });
        expect($('a[href="/tools"]')).toBeNull();
        await act(async () => typeInto(textarea(), '{"saved":true}'));
        await wait(900);
        expect(localStorage.getItem('json-grid-view:input')).toBe('{"saved":true}');
    });

    it('clears to an empty state', async () => {
        await mount();
        await act(async () => buttonNamed('Clear').click());
        await wait();
        expect(textarea().value).toBe('');
        expect(host.textContent).toContain('load a sample to see the grid here');
    });

    it('stays empty on the next visit after being cleared', async () => {
        localStorage.setItem('json-grid-view:input', '');
        await mount();
        expect(textarea().value).toBe('');
    });

    it('keeps the selection when the same data is reformatted, and drops it for a new document', async () => {
        await mount();
        await act(async () => $('[data-jg-key]')!.click());
        await act(async () => buttonNamed('Minify').click());
        expect($('.path-text')!.textContent).toBe('data["@context"]');
        expect($('.jg-selected')).not.toBeNull();
        await act(async () => buttonNamed('Clear').click());
        expect($('.path-text')).toBeNull();
    });

    it('leads from the grid to an error when the editor is hidden', async () => {
        localStorage.setItem('json-grid-view:input', '{"a":1,}');
        await mount();
        const workspace = $('main')!;
        await act(async () => $('.view-btn[data-view="output"]')!.click());
        expect(workspace.dataset.view).toBe('output');
        await act(async () => buttonNamed('Show in editor').click());
        await wait(50);
        expect(workspace.dataset.view).toBe('split');
        expect(textarea().selectionStart).toBe(7);
    });
});
