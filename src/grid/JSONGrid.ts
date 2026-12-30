/** Framework-agnostic renderer: shows JSON as nested tables and cards in any element. */
import {
    JsonArray,
    JsonObject,
    JsonPath,
    JsonValue,
    SearchMatch,
    isContainer,
    isPlainObject,
    plural,
} from '../core';
import { button, el } from './dom';
import { FIRST_PAGE, PAGE_SIZE, PageWindow, SHOW_ALL_LIMIT, isInPage, isPageAction, movePage, pageContaining, pageSlice } from './paging';
import { previewOf } from './preview';
import { renderPrimitive } from './primitive';
import { ArrayView, SortState, VALUE_COLUMN, cellValue, defaultArrayView, displayOrder, nextSort, tableColumns } from './table-model';

/** Most rows "Expand all" will open, so huge files don't freeze the tab. */
const EXPAND_BUDGET = 20000;
/** On first render, open levels until roughly this many rows are showing. */
const INITIAL_BUDGET = 120;
const INITIAL_DEPTH = 3;
/** Single-child wrappers opened on first render, so very deep documents stay light. */
const MAX_OPEN_WRAPPERS = 100;

interface NodeHandle {
    key: string;
    path: JsonPath;
    value: JsonObject | JsonArray;
    toggle: HTMLButtonElement;
    body: HTMLElement;
    built: boolean;
}

type ListHandle = NodeHandle & { value: JsonArray };
type ObjectHandle = NodeHandle & { value: JsonObject };

const isListHandle = (handle: NodeHandle): handle is ListHandle => Array.isArray(handle.value);

export interface JSONGridOptions {
    /** Called when the user selects a key or value (null when cleared). */
    onSelect?: (path: JsonPath | null) => void;
    /** Called when the user asks to export a list as CSV. */
    onExportCsv?: (path: JsonPath) => void;
}

const pathKey = (path: JsonPath): string => JSON.stringify(path);
const matchKey = (m: SearchMatch): string => (m.kind === 'key' ? 'k' : 'v') + pathKey(m.path);

/** The children of a container as [segment, value] pairs, limited to one page. */
function childrenOf(value: JsonObject | JsonArray, page: PageWindow): [string | number, JsonValue][] {
    if (Array.isArray(value)) return pageSlice(page, value).map((child, i) => [page.start + i, child]);
    return pageSlice(page, Object.keys(value)).map((key) => [key, value[key]]);
}

export class JSONGrid {
    private readonly container: HTMLElement;
    private readonly options: JSONGridOptions;
    private data: JsonValue = null;
    private hasData = false;

    // View state, kept across edits so typing doesn't collapse everything.
    private expanded = new Set<string>();
    private arrayViews = new Map<string, ArrayView>();
    private sorts = new Map<string, SortState>();
    private pages = new Map<string, PageWindow>();

    // Rendered elements, scoped to this instance (no global ids).
    private nodes = new Map<string, NodeHandle>();
    private keyEls = new Map<string, HTMLElement>();
    private valueEls = new Map<string, HTMLElement>();

    private selectedKey: string | null = null;
    private matchKeys = new Set<string>();
    private activeMatchKey: string | null = null;

    private readonly handleClick = (event: MouseEvent): void => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const toggle = target.closest<HTMLElement>('[data-jg-node]');
        if (toggle) {
            const handle = this.nodes.get(toggle.dataset.jgNode ?? '');
            if (handle) this.setExpanded(handle, !this.expanded.has(handle.key));
            return;
        }
        const action = target.closest<HTMLElement>('[data-jg-action]');
        if (action) {
            this.runAction(action);
            return;
        }
        if (target.closest('a')) return; // let links open
        const selectable = target.closest<HTMLElement>('[data-jg-value], [data-jg-key]');
        const key = selectable?.dataset.jgValue ?? selectable?.dataset.jgKey;
        if (key) this.select(JSON.parse(key) as JsonPath);
    };

    constructor(container: HTMLElement, options: JSONGridOptions = {}) {
        this.container = container;
        this.options = options;
        container.classList.add('json-grid-container');
        container.addEventListener('click', this.handleClick);
    }

    /**
     * Shows new data. With preserveState, open nodes, sorting, table/cards
     * choices and the selection carry over wherever the paths still exist.
     */
    setData(data: JsonValue, options: { preserveState?: boolean } = {}): void {
        const firstRender = !this.hasData;
        this.data = data;
        this.hasData = true;
        if (!options.preserveState || firstRender) {
            this.expanded.clear();
            this.arrayViews.clear();
            this.sorts.clear();
            this.pages.clear();
            this.selectedKey = null;
            this.matchKeys.clear();
            this.activeMatchKey = null;
            this.applyInitialExpansion();
        }
        this.render();
    }

    clear(): void {
        this.data = null;
        this.hasData = false;
        this.selectedKey = null;
        this.render();
    }

    destroy(): void {
        this.container.removeEventListener('click', this.handleClick);
        this.container.classList.remove('json-grid-container');
        this.container.replaceChildren();
    }

    // -- Expanding and collapsing -------------------------------------------

    /** Opens everything, up to a row budget. Returns truncated if the budget ran out. */
    expandAll(): { truncated: boolean } {
        return this.expandToDepth(Infinity);
    }

    /** Opens the given number of levels (1 = top level only). */
    expandToDepth(levels: number): { truncated: boolean } {
        const result = this.expandWithin(levels, EXPAND_BUDGET);
        this.render();
        return result;
    }

    collapseAll(): void {
        this.expanded = new Set([pathKey([])]);
        this.render();
    }

    /**
     * Makes the key or value at a path visible: opens its ancestors and pages
     * far enough into long lists. Returns the element so the caller can scroll.
     */
    reveal(path: JsonPath, kind: SearchMatch['kind'] = 'value'): HTMLElement | null {
        if (!this.hasData) return null;
        for (let i = 0; i < path.length; i++) {
            const handle = this.nodes.get(pathKey(path.slice(0, i)));
            if (!handle) continue; // list items in card and table views are always open
            this.ensureInPage(handle, path[i]);
            if (!this.expanded.has(handle.key)) this.setExpanded(handle, true);
        }
        const key = pathKey(path);
        return (kind === 'key' ? this.keyEls.get(key) : this.valueEls.get(key)) ?? this.keyEls.get(key) ?? null;
    }

    // -- Selection and search highlighting -----------------------------------

    select(path: JsonPath | null, notify = true): void {
        this.toggleStateClass(this.selectedKey, 'jg-selected', false);
        this.selectedKey = path ? pathKey(path) : null;
        this.toggleStateClass(this.selectedKey, 'jg-selected', true);
        if (notify) this.options.onSelect?.(path);
    }

    setMatches(matches: SearchMatch[]): void {
        for (const mk of this.matchKeys) this.matchElement(mk)?.classList.remove('jg-match', 'jg-match-active');
        this.matchKeys = new Set(matches.map(matchKey));
        if (this.activeMatchKey && !this.matchKeys.has(this.activeMatchKey)) this.activeMatchKey = null;
        for (const mk of this.matchKeys) this.matchElement(mk)?.classList.add('jg-match');
        if (this.activeMatchKey) this.matchElement(this.activeMatchKey)?.classList.add('jg-match-active');
    }

    setActiveMatch(match: SearchMatch | null): void {
        if (this.activeMatchKey) this.matchElement(this.activeMatchKey)?.classList.remove('jg-match-active');
        this.activeMatchKey = match ? matchKey(match) : null;
        if (this.activeMatchKey) this.matchElement(this.activeMatchKey)?.classList.add('jg-match-active');
    }

    // -- Internals ------------------------------------------------------------

    private matchElement(mk: string): HTMLElement | undefined {
        const key = mk.slice(1);
        return mk[0] === 'k' ? this.keyEls.get(key) : this.valueEls.get(key);
    }

    private toggleStateClass(key: string | null, className: string, on: boolean): void {
        if (key === null) return;
        this.keyEls.get(key)?.classList.toggle(className, on);
        this.valueEls.get(key)?.classList.toggle(className, on);
    }

    private applyInitialExpansion(): void {
        this.expandWithin(INITIAL_DEPTH, INITIAL_BUDGET);
        // Open chains of single-child wrappers like {"data": {"items": [...]}}.
        let value: JsonValue = this.data;
        const path: JsonPath = [];
        while (isContainer(value) && path.length < MAX_OPEN_WRAPPERS) {
            const children = childrenOf(value, FIRST_PAGE);
            if (children.length !== 1 || !isContainer(children[0][1])) break;
            path.push(children[0][0]);
            this.expanded.add(pathKey(path));
            value = children[0][1];
        }
    }

    private expandWithin(maxDepth: number, budget: number): { truncated: boolean } {
        const expanded = new Set<string>([pathKey([])]);
        let remaining = budget;
        let truncated = false;
        const queue: [JsonValue, JsonPath, number][] = [[this.data, [], 0]];

        for (let q = 0; q < queue.length; q++) {
            const [value, path, depth] = queue[q];
            if (!isContainer(value) || depth >= maxDepth) continue;
            const key = pathKey(path);
            const children = childrenOf(value, this.pages.get(key) ?? FIRST_PAGE);
            if (path.length > 0) {
                if (children.length > remaining) {
                    truncated = true;
                    continue;
                }
                expanded.add(key);
            }
            remaining -= children.length;
            for (const [seg, child] of children) {
                if (isContainer(child)) queue.push([child, [...path, seg], depth + 1]);
            }
        }

        this.expanded = expanded;
        return { truncated };
    }

    private render(): void {
        this.nodes.clear();
        this.keyEls.clear();
        this.valueEls.clear();
        if (!this.hasData) {
            this.container.replaceChildren();
            return;
        }
        const root = el('div', 'jg-root');
        root.append(this.renderValue(this.data, []));
        this.container.replaceChildren(root);
    }

    private setExpanded(handle: NodeHandle, open: boolean): void {
        if (open) {
            this.expanded.add(handle.key);
            if (!handle.built) this.buildBody(handle);
            handle.body.hidden = false;
        } else {
            this.expanded.delete(handle.key);
            handle.body.hidden = true;
        }
        this.updateToggle(handle);
    }

    private updateToggle(handle: NodeHandle): void {
        handle.toggle.setAttribute('aria-expanded', String(this.expanded.has(handle.key)));
    }

    private buildBody(handle: NodeHandle): void {
        handle.built = true;
        handle.body.replaceChildren(isListHandle(handle) ? this.renderList(handle) : this.renderObject(handle as ObjectHandle));
        handle.body.hidden = !this.expanded.has(handle.key);
    }

    private rebuild(handle: NodeHandle): void {
        const own = handle.key;
        const prefix = own.slice(0, -1) + (handle.path.length ? ',' : '');
        const purge = (map: Map<string, unknown>) => {
            for (const k of map.keys()) if (k !== own && k.startsWith(prefix)) map.delete(k);
        };
        purge(this.nodes);
        purge(this.keyEls);
        purge(this.valueEls);
        this.buildBody(handle);
    }

    private pageFor(handle: NodeHandle): PageWindow {
        return this.pages.get(handle.key) ?? FIRST_PAGE;
    }

    private viewFor(handle: ListHandle): ArrayView {
        return this.arrayViews.get(handle.key) ?? defaultArrayView(handle.value);
    }

    /** Where a child sits in display order, or -1 if it isn't there. */
    private positionOf(handle: NodeHandle, segment: string | number): number {
        if (!isListHandle(handle)) return Object.keys(handle.value).indexOf(String(segment));
        if (typeof segment !== 'number') return -1;
        const sort = this.sorts.get(handle.key);
        const isSortedTable = sort && handle.value.some(isPlainObject) && this.viewFor(handle) === 'table';
        return isSortedTable ? displayOrder(handle.value, sort).indexOf(segment) : segment;
    }

    private ensureInPage(handle: NodeHandle, segment: string | number): void {
        const position = this.positionOf(handle, segment);
        if (position < 0 || isInPage(this.pageFor(handle), position)) return;
        this.pages.set(handle.key, pageContaining(position));
        if (handle.built) this.rebuild(handle);
    }

    private runAction(source: HTMLElement): void {
        const { jgTarget = '', jgAction: action, jgColumn: column } = source.dataset;
        const handle = this.nodes.get(jgTarget);
        if (!handle || !action) return;
        if (action === 'csv') {
            this.options.onExportCsv?.(handle.path);
            return;
        }

        if (action === 'view-cards' || action === 'view-table') {
            this.arrayViews.set(handle.key, action === 'view-table' ? 'table' : 'cards');
        } else if (action === 'sort' && column !== undefined) {
            this.sortBy(handle, column);
        } else if (isPageAction(action)) {
            this.pages.set(handle.key, movePage(this.pageFor(handle), action));
        }
        this.rebuild(handle);

        // The clicked button was replaced; keep keyboard focus in the same place.
        const replacement = Array.from(handle.body.querySelectorAll<HTMLElement>('[data-jg-action]')).find(
            ({ dataset }) => dataset.jgTarget === handle.key && dataset.jgAction === action && dataset.jgColumn === column,
        );
        (replacement ?? handle.toggle).focus();
    }

    private sortBy(handle: NodeHandle, column: string): void {
        const sort = nextSort(this.sorts.get(handle.key), column);
        if (sort) this.sorts.set(handle.key, sort);
        else this.sorts.delete(handle.key);
        this.pages.delete(handle.key); // a new order starts at the top
    }

    // -- Rendering ------------------------------------------------------------

    private renderValue(value: JsonValue, path: JsonPath): HTMLElement {
        return isContainer(value) ? this.renderNode(value, path) : this.renderLeaf(value, path);
    }

    private renderNode(value: JsonObject | JsonArray, path: JsonPath): HTMLElement {
        const isArray = Array.isArray(value);
        const count = isArray ? value.length : Object.keys(value).length;
        if (count === 0) {
            const empty = el('span', 'jg-value jg-empty', isArray ? '[]' : '{}');
            empty.title = isArray ? 'Empty list' : 'Empty object';
            return empty;
        }

        const key = pathKey(path);
        const wrap = el('div', 'jg-node');
        const toggle = button('jg-toggle');
        toggle.dataset.jgNode = key;
        toggle.append(el('span', 'jg-count', plural(count, isArray ? 'item' : 'key')));
        const preview = previewOf(value);
        if (preview) toggle.append(el('span', 'jg-preview', preview));

        const body = el('div', 'jg-node-body');
        const handle: NodeHandle = { key, path, value, toggle, body, built: false };
        this.nodes.set(key, handle);
        wrap.append(toggle, body);

        if (this.expanded.has(key)) this.buildBody(handle);
        else body.hidden = true;
        this.updateToggle(handle);
        return wrap;
    }

    private renderLeaf(value: JsonValue, path: JsonPath): HTMLElement {
        const { node, annotation } = renderPrimitive(value, path);
        this.registerValue(node, path);
        if (!annotation) return node;
        const wrap = el('span', 'jg-primitive');
        wrap.append(node, el('span', 'jg-annotation', annotation));
        return wrap;
    }

    private registerKey(node: HTMLElement, path: JsonPath): void {
        const key = pathKey(path);
        node.dataset.jgKey = key;
        this.keyEls.set(key, node);
        this.applyStateClasses(node, key, 'k');
    }

    private registerValue(node: HTMLElement, path: JsonPath): void {
        const key = pathKey(path);
        node.dataset.jgValue = key;
        this.valueEls.set(key, node);
        this.applyStateClasses(node, key, 'v');
    }

    private applyStateClasses(node: HTMLElement, key: string, kind: 'k' | 'v'): void {
        if (this.selectedKey === key) node.classList.add('jg-selected');
        if (this.matchKeys.has(kind + key)) node.classList.add('jg-match');
        if (this.activeMatchKey === kind + key) node.classList.add('jg-match-active');
    }

    private keyButton(label: string, path: JsonPath, extraClass = ''): HTMLButtonElement {
        const node = button(`jg-key ${extraClass}`.trim(), label);
        this.registerKey(node, path);
        return node;
    }

    private actionButton(action: string, target: string, label: string, className = 'jg-chip'): HTMLButtonElement {
        const node = button(className, label);
        node.dataset.jgAction = action;
        node.dataset.jgTarget = target;
        return node;
    }

    private keyHeader(label: string, path: JsonPath): HTMLTableCellElement {
        const th = el('th', 'jg-key-cell');
        th.scope = 'row';
        th.append(this.keyButton(label, path));
        return th;
    }

    private indexHeader(index: number, path: JsonPath): HTMLTableCellElement {
        const th = el('th', 'jg-key-cell jg-index-cell');
        th.scope = 'row';
        th.append(this.keyButton(String(index), path, 'jg-index'));
        return th;
    }

    /** A table of the rows on the current page, with pager rows above and below when there are more. */
    private pagedTable<T>(
        handle: NodeHandle,
        items: T[],
        { className = '', columns = 2 }: { className?: string; columns?: number },
        renderRow: (item: T) => HTMLTableRowElement,
    ): HTMLTableElement {
        const total = items.length;
        const page = this.pageFor(handle);
        const end = Math.min(total, page.start + page.count);
        const summary = `Showing ${(page.start + 1).toLocaleString()}–${end.toLocaleString()} of ${total.toLocaleString()}.`;

        const pagerRow = (...buttons: HTMLButtonElement[]) => {
            const td = el('td');
            td.colSpan = columns;
            td.append(el('span', 'jg-more-text', summary), ...buttons);
            const tr = el('tr', 'jg-more-row');
            tr.append(td);
            return tr;
        };

        const tbody = el('tbody');
        if (page.start > 0) {
            tbody.append(pagerRow(
                this.actionButton('earlier', handle.key, `Show ${Math.min(PAGE_SIZE, page.start)} earlier`),
                this.actionButton('first', handle.key, 'Back to start'),
            ));
        }
        tbody.append(...pageSlice(page, items).map(renderRow));
        if (end < total) {
            const more = this.actionButton('more', handle.key, `Show ${Math.min(PAGE_SIZE, total - end)} more`);
            const all = this.actionButton('all', handle.key, `Show all ${total.toLocaleString()}`);
            tbody.append(total <= SHOW_ALL_LIMIT ? pagerRow(more, all) : pagerRow(more));
        }

        const table = el('table', `jg-table ${className}`.trim());
        table.append(tbody);
        return table;
    }

    private renderObject(handle: ObjectHandle): HTMLElement {
        return this.pagedTable(handle, Object.keys(handle.value), {}, (key) => {
            const path = [...handle.path, key];
            const td = el('td', 'jg-value-cell');
            td.append(this.renderValue(handle.value[key], path));
            const tr = el('tr');
            tr.append(this.keyHeader(key, path), td);
            return tr;
        });
    }

    private renderList(handle: ListHandle): HTMLElement {
        // Lists of plain values, or lists of lists, have no columns to switch to.
        if (!handle.value.some(isPlainObject)) return this.renderCards(handle);

        const view = this.viewFor(handle);
        const wrap = el('div', 'jg-array');
        wrap.append(this.renderListToolbar(handle, view), view === 'table' ? this.renderDataTable(handle) : this.renderCards(handle));
        return wrap;
    }

    private renderListToolbar(handle: ListHandle, view: ArrayView): HTMLElement {
        const group = el('div', 'jg-segmented');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', 'Show items as');
        for (const [mode, label] of [['cards', 'Cards'], ['table', 'Table']] as const) {
            const option = this.actionButton(`view-${mode}`, handle.key, label, 'jg-segment');
            option.setAttribute('aria-pressed', String(view === mode));
            group.append(option);
        }
        const toolbar = el('div', 'jg-array-toolbar');
        toolbar.append(group, this.actionButton('csv', handle.key, 'Export CSV'));
        return toolbar;
    }

    /** One row per item. Objects become vertical cards of key/value rows, which suits wide objects. */
    private renderCards(handle: ListHandle): HTMLElement {
        return this.pagedTable(handle, [...handle.value.keys()], { className: 'jg-cards' }, (i) => {
            const item = handle.value[i];
            const path = [...handle.path, i];
            const isCard = isPlainObject(item) && Object.keys(item).length > 0;
            const td = el('td', isCard ? 'jg-card-cell' : 'jg-value-cell');
            td.append(isCard ? this.renderCard(item, path) : this.renderValue(item, path));
            const tr = el('tr');
            tr.append(this.indexHeader(i, path), td);
            return tr;
        });
    }

    private renderCard(item: JsonObject, itemPath: JsonPath): HTMLElement {
        const card = el('div', 'jg-card');
        for (const key of Object.keys(item)) {
            const path = [...itemPath, key];
            const value = el('div', 'jg-card-value');
            value.append(this.renderValue(item[key], path));
            const row = el('div', 'jg-card-row');
            row.append(this.keyButton(key, path, 'jg-card-key'), value);
            card.append(row);
        }
        return card;
    }

    /** Objects as rows, keys as sortable columns. Good for API rows and exports. */
    private renderDataTable(handle: ListHandle): HTMLElement {
        const columns = tableColumns(handle.value);
        const sort = this.sorts.get(handle.key);
        const options = { className: 'jg-data-table', columns: columns.length + 1 };

        const table = this.pagedTable(handle, displayOrder(handle.value, sort), options, (i) => {
            const tr = el('tr');
            tr.append(this.indexHeader(i, [...handle.path, i]), ...columns.map((column) => this.renderCell(handle, i, column)));
            return tr;
        });
        table.prepend(this.renderTableHead(handle, columns, sort));

        const scroller = el('div', 'jg-table-scroll');
        scroller.append(table);
        return scroller;
    }

    private renderTableHead(handle: ListHandle, columns: string[], sort: SortState | undefined): HTMLElement {
        const corner = el('th', 'jg-index-head', '#');
        corner.scope = 'col';
        const row = el('tr');
        row.append(corner);
        for (const column of columns) {
            const sortButton = this.actionButton('sort', handle.key, column === VALUE_COLUMN ? '(value)' : column, 'jg-sort');
            sortButton.dataset.jgColumn = column;
            sortButton.title = 'Sort by this column';
            const th = el('th');
            th.scope = 'col';
            const direction = sort?.column === column ? sort.direction : 0;
            th.setAttribute('aria-sort', direction === 1 ? 'ascending' : direction === -1 ? 'descending' : 'none');
            th.append(sortButton);
            row.append(th);
        }
        const thead = el('thead');
        thead.append(row);
        return thead;
    }

    private renderCell(handle: ListHandle, index: number, column: string): HTMLTableCellElement {
        const td = el('td', 'jg-value-cell');
        const value = cellValue(handle.value[index], column);
        if (value === undefined) {
            td.classList.add('jg-missing');
        } else if (column === VALUE_COLUMN) {
            td.append(this.renderValue(value, [...handle.path, index]));
        } else {
            const path = [...handle.path, index, column];
            this.registerKey(td, path);
            td.append(this.renderValue(value, path));
        }
        return td;
    }
}
