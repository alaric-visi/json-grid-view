// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JSONGrid, PAGE_SIZE } from './json-grid';
import { JsonPath, parseJson } from './json-tools';

let container: HTMLElement;

beforeEach(() => {
    document.body.innerHTML = '';
    container = document.createElement('div');
    document.body.appendChild(container);
});

const toggles = () => Array.from(container.querySelectorAll<HTMLButtonElement>('.jg-toggle'));
const toggleFor = (path: JsonPath) => container.querySelector<HTMLButtonElement>(`[data-jg-node='${JSON.stringify(path)}']`);
const keyFor = (path: JsonPath) => container.querySelector<HTMLElement>(`[data-jg-key='${JSON.stringify(path)}']`);
const valueFor = (path: JsonPath) => container.querySelector<HTMLElement>(`[data-jg-value='${JSON.stringify(path)}']`);

const gsc = {
    rows: [
        { keys: ['b query', 'https://example.com/b'], clicks: 5, impressions: 100 },
        { keys: ['a query', 'https://example.com/a'], clicks: 50, impressions: 900 },
        { keys: ['c query', 'https://example.com/c'], clicks: 12, impressions: 300 },
    ],
    responseAggregationType: 'byPage',
};

describe('JSONGrid', () => {
    it('labels nodes clearly, with no "1 items" and no toggle for empty containers', () => {
        new JSONGrid(container).setData({ one: [1], none: {}, list: [], obj: { a: 1, b: 2 } });
        const labels = toggles().map((t) => t.querySelector('.jg-count')!.textContent);
        expect(labels).toEqual(['4 keys', '1 item', '2 keys']);
        expect(Array.from(container.querySelectorAll('.jg-empty')).map((e) => e.textContent)).toEqual(['{}', '[]']);
    });

    it('uses aria-expanded buttons and toggles without any global ids', () => {
        new JSONGrid(container).setData({ deep: { deeper: { deepest: { x: 1 } } }, other: 1 });
        expect(container.querySelector('[id]')).toBeNull();
        const deepest = toggleFor(['deep', 'deeper', 'deepest'])!;
        expect(deepest.getAttribute('aria-expanded')).toBe('false');
        deepest.click();
        expect(deepest.getAttribute('aria-expanded')).toBe('true');
        expect(valueFor(['deep', 'deeper', 'deepest', 'x'])?.textContent).toBe('1');
    });

    it('does not build collapsed branches until they are opened', () => {
        const data = { a: { b: { c: { d: { e: { f: 'hidden' } } } } }, z: 1 };
        new JSONGrid(container).setData(data);
        expect(valueFor(['a', 'b', 'c', 'd', 'e', 'f'])).toBeNull();
    });

    it('opens single-child wrappers on first render', () => {
        new JSONGrid(container).setData([{ kind: 'Listing', data: { children: [{ data: { title: 'x' } }] } }]);
        expect(toggleFor([])!.getAttribute('aria-expanded')).toBe('true');
    });

    it('shows API rows as a sortable table, and can switch to cards', () => {
        new JSONGrid(container).setData(gsc);
        const table = container.querySelector('.jg-data-table')!;
        const headers = Array.from(table.querySelectorAll('thead .jg-sort')).map((b) => b.textContent);
        expect(headers).toEqual(['keys', 'clicks', 'impressions']);
        const rowOrder = () => Array.from(container.querySelectorAll('.jg-data-table tbody .jg-index')).map((b) => b.textContent);
        expect(rowOrder()).toEqual(['0', '1', '2']);

        const sortBy = (label: string) =>
            Array.from(container.querySelectorAll<HTMLButtonElement>('.jg-sort')).find((b) => b.dataset.jgColumn === label)!.click();
        sortBy('clicks');
        expect(rowOrder()).toEqual(['0', '2', '1']);
        expect(container.querySelector('th[aria-sort="ascending"]')).not.toBeNull();
        sortBy('clicks');
        expect(rowOrder()).toEqual(['1', '2', '0']);
        expect(document.activeElement?.textContent).toBe('clicks▼'); // focus survives the rebuild
        sortBy('clicks');
        expect(rowOrder()).toEqual(['0', '1', '2']);

        container.querySelector<HTMLButtonElement>('[data-jg-action="view-cards"]')!.click();
        expect(container.querySelector('.jg-data-table')).toBeNull();
        expect(container.querySelectorAll('.jg-card')).toHaveLength(3);
    });

    it('reports selections with their path', () => {
        const onSelect = vi.fn();
        new JSONGrid(container, { onSelect }).setData(gsc);
        valueFor(['rows', 1, 'clicks'])!.click();
        expect(onSelect).toHaveBeenLastCalledWith(['rows', 1, 'clicks']);
        expect(valueFor(['rows', 1, 'clicks'])!.classList.contains('jg-selected')).toBe(true);
        keyFor(['responseAggregationType'])!.click();
        expect(onSelect).toHaveBeenLastCalledWith(['responseAggregationType']);
        expect(valueFor(['rows', 1, 'clicks'])!.classList.contains('jg-selected')).toBe(false);
    });

    it('asks the host to export CSV for a list', () => {
        const onExportCsv = vi.fn();
        new JSONGrid(container, { onExportCsv }).setData(gsc);
        container.querySelector<HTMLButtonElement>('[data-jg-action="csv"]')!.click();
        expect(onExportCsv).toHaveBeenCalledWith(['rows']);
    });

    it('pages long lists and reveals matches beyond the first page', () => {
        const list = Array.from({ length: 450 }, (_, i) => ({ id: i, name: `item ${i}` }));
        const grid = new JSONGrid(container);
        grid.setData({ list });
        expect(container.querySelectorAll('.jg-data-table tbody tr:not(.jg-more-row)')).toHaveLength(PAGE_SIZE);
        expect(container.querySelector('.jg-more-row')?.textContent).toContain('Showing 1–100 of 450.');

        // Revealing a far-away row jumps to its page instead of rendering everything before it.
        const element = grid.reveal(['list', 321, 'name'], 'value');
        expect(element?.textContent).toBe('item 321');
        const bodyRows = () => container.querySelectorAll('.jg-data-table tbody tr:not(.jg-more-row)');
        expect(bodyRows()).toHaveLength(PAGE_SIZE);
        const pagers = Array.from(container.querySelectorAll('.jg-more-row')).map((r) => r.textContent);
        expect(pagers[0]).toContain('Showing 301–400 of 450.');
        expect(pagers[0]).toContain('Show 100 earlier');
        expect(pagers[1]).toContain('Show 50 more');

        const click = (action: string) => container.querySelector<HTMLButtonElement>(`[data-jg-action="${action}"]`)!.click();
        click('earlier');
        expect(bodyRows()).toHaveLength(200);
        expect(container.querySelector('.jg-more-row')?.textContent).toContain('Showing 201–400 of 450.');
        click('first');
        expect(bodyRows()).toHaveLength(PAGE_SIZE);
        expect(container.querySelector('.jg-more-row')?.textContent).toContain('Showing 1–100 of 450.');
        click('all');
        expect(bodyRows()).toHaveLength(450);
        expect(container.querySelector('.jg-more-row')).toBeNull();
    });

    it('reveals a match inside collapsed branches and highlights it', () => {
        const data = parseJson('{"a":{"b":{"c":{"d":{"e":{"f":"needle"}}}}}}');
        const grid = new JSONGrid(container);
        grid.setData(data);
        const match = { path: ['a', 'b', 'c', 'd', 'e', 'f'], kind: 'value' as const };
        grid.setMatches([match]);
        const element = grid.reveal(match.path, match.kind);
        grid.setActiveMatch(match);
        expect(element?.textContent).toBe('needle');
        expect(element?.classList.contains('jg-match')).toBe(true);
        expect(element?.classList.contains('jg-match-active')).toBe(true);
    });

    it('keeps open nodes, sorting and selection when the data is edited', () => {
        const grid = new JSONGrid(container);
        grid.setData({ a: { b: { c: { d: 1 } }, x: 1 }, y: 2 });
        toggleFor(['a', 'b', 'c'])!.click();
        grid.select(['a', 'b', 'c', 'd'], false);
        grid.setData({ a: { b: { c: { d: 2 } }, x: 1 }, y: 2 }, { preserveState: true });
        const value = valueFor(['a', 'b', 'c', 'd'])!;
        expect(value.textContent).toBe('2');
        expect(value.classList.contains('jg-selected')).toBe(true);
        grid.setData({ a: { b: { c: { d: 3 } }, x: 1 }, y: 2 });
        expect(valueFor(['a', 'b', 'c', 'd'])).toBeNull(); // a new document starts fresh
    });

    it('limits Expand all on huge documents', () => {
        const big = Array.from({ length: 400 }, (_, i) => ({ i, children: Array.from({ length: 100 }, (_, j) => ({ j })) }));
        const grid = new JSONGrid(container);
        grid.setData({ big });
        const result = grid.expandAll();
        expect(result.truncated).toBe(true);
        expect(container.querySelectorAll('tr').length).toBeLessThan(25000);
        grid.collapseAll();
        expect(toggles().filter((t) => t.getAttribute('aria-expanded') === 'true')).toHaveLength(1);
    });

    it('renders values safely and helpfully', () => {
        new JSONGrid(container).setData(
            parseJson(
                JSON.stringify({
                    html: '<img src=x onerror=alert(1)>',
                    url: 'https://www.example.com/page',
                    js: 'javascript:alert(1)',
                    '@type': 'Product',
                    created: 1750562079,
                    empty: '',
                }).replace('}', ',"id":1234567890123456789}'),
            ),
        );
        expect(container.querySelector('img')).toBeNull();
        expect(valueFor(['html'])!.textContent).toBe('<img src=x onerror=alert(1)>');
        expect(valueFor(['url'])!.getAttribute('href')).toBe('https://www.example.com/page');
        expect(valueFor(['url'])!.getAttribute('rel')).toBe('noopener noreferrer');
        expect(valueFor(['js'])!.tagName).toBe('SPAN');
        expect(valueFor(['@type'])!.getAttribute('href')).toBe('https://schema.org/Product');
        expect(container.querySelector('.jg-annotation')!.textContent).toBe('2025-06-22 03:14:39 UTC');
        expect(valueFor(['empty'])!.textContent).toBe('""');
        expect(valueFor(['id'])!.textContent).toBe('1234567890123456789');
        expect(valueFor(['id'])!.classList.contains('jg-exact')).toBe(true);
    });

    it('previews schema.org types on collapsed nodes', () => {
        new JSONGrid(container).setData({
            '@context': 'https://schema.org',
            '@graph': [{ '@type': 'Organization', sameAs: ['a', 'b'] }, { '@type': 'Product', offers: { '@type': 'Offer' } }],
        });
        const offers = toggleFor(['@graph', 1, 'offers'])!;
        expect(offers.querySelector('.jg-preview')!.textContent).toBe('Offer');
        expect(toggleFor(['@graph', 0, 'sameAs'])!.querySelector('.jg-preview')!.textContent).toBe('a, b');
    });

    it('cleans up after itself', () => {
        const grid = new JSONGrid(container);
        grid.setData({ a: 1 });
        grid.destroy();
        expect(container.childElementCount).toBe(0);
        expect(container.classList.contains('json-grid-container')).toBe(false);
    });
});
