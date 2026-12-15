import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import './styles.css';
import { AboutDialog } from './AboutDialog';
import { JSONGrid } from './json-grid';
import {
    JsonArray,
    JsonParseError,
    JsonPath,
    JsonStats,
    JsonValue,
    PATH_FORMAT_LABELS,
    PathFormat,
    SearchMatch,
    computeStats,
    countJsonLdBlocks,
    extractJsonLd,
    findMatches,
    formatBytes,
    formatPath,
    getAtPath,
    isPlainObject,
    parseJson,
    parseJsonLines,
    stringifyJson,
    toCsv,
    utf8Length,
} from './json-tools';

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------


/** Above this, the input isn't saved between visits (browser storage is ~5 MB). */
const STORAGE_LIMIT = 2_000_000;
/** Edits larger than this replace the text directly instead of going through undo. */
const UNDOABLE_LIMIT = 1_000_000;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const SEARCH_LIMIT = 2000;

// ---------------------------------------------------------------------------
// Samples
// ---------------------------------------------------------------------------

const productJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'Organization',
            '@id': 'https://www.example.com/#organization',
            name: 'Example Outdoor Co.',
            url: 'https://www.example.com/',
            logo: 'https://www.example.com/images/logo.png',
            sameAs: ['https://www.linkedin.com/company/example', 'https://www.instagram.com/example'],
        },
        {
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.example.com/' },
                { '@type': 'ListItem', position: 2, name: 'Tents', item: 'https://www.example.com/tents/' },
                { '@type': 'ListItem', position: 3, name: 'Ridgeline 2-Person Tent' },
            ],
        },
        {
            '@type': 'Product',
            '@id': 'https://www.example.com/tents/ridgeline-2/#product',
            name: 'Ridgeline 2-Person Tent',
            sku: 'RL2-GRN',
            gtin13: '5012345678900',
            brand: { '@type': 'Brand', name: 'Example Outdoor Co.' },
            image: ['https://www.example.com/images/ridgeline-2-front.jpg', 'https://www.example.com/images/ridgeline-2-side.jpg'],
            description: 'A lightweight three-season tent that pitches in under five minutes.',
            offers: {
                '@type': 'Offer',
                url: 'https://www.example.com/tents/ridgeline-2/',
                price: '249.00',
                priceCurrency: 'GBP',
                availability: 'https://schema.org/InStock',
                priceValidUntil: '2026-12-31',
                seller: { '@id': 'https://www.example.com/#organization' },
            },
            aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.6, reviewCount: 128 },
        },
    ],
};

const searchConsoleRows: [string, string, number, number, number, number][] = [
    ['json ld generator', 'https://www.example.com/tools/json-ld/', 412, 9120, 0.04517543859649123, 4.271929824561403],
    ['schema markup validator', 'https://www.example.com/tools/schema-validator/', 268, 7311, 0.03665709205307072, 6.034058268362741],
    ['product schema example', 'https://www.example.com/guides/product-schema/', 187, 2954, 0.06330399458361544, 3.10832769126608],
    ['breadcrumb schema', 'https://www.example.com/guides/breadcrumb-schema/', 96, 3402, 0.02821869488536155, 8.420341],
    ['faq schema deprecated', 'https://www.example.com/blog/faq-rich-results-changes/', 73, 1288, 0.056677018633540376, 5.512422360248447],
    ['json ld vs microdata', 'https://www.example.com/blog/json-ld-vs-microdata/', 41, 1903, 0.021544929059379925, 11.30425643720441],
    ['organization schema logo', 'https://www.example.com/guides/organization-schema/', 18, 655, 0.02748091603053435, 7.9],
    ['review snippet schema', 'https://www.example.com/guides/review-schema/', 0, 214, 0, 23.6],
];

const searchConsoleResponse = {
    rows: searchConsoleRows.map(([query, page, clicks, impressions, ctr, position]) => ({
        keys: [query, page],
        clicks,
        impressions,
        ctr,
        position,
    })),
    responseAggregationType: 'byPage',
};

const pageSourceSample = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>How to add product schema | Example Outdoor Co.</title>
  <link rel="canonical" href="https://www.example.com/guides/product-schema/">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": "How to add product schema",
    "datePublished": "2026-03-04T09:00:00+00:00",
    "dateModified": "2026-09-18T14:30:00+00:00",
    "author": { "@type": "Person", "name": "Sam Rivera", "url": "https://www.example.com/authors/sam-rivera/" },
    "publisher": { "@id": "https://www.example.com/#organization" },
    "image": "https://www.example.com/images/product-schema-guide.jpg"
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.example.com/" },
      { "@type": "ListItem", "position": 2, "name": "Guides", "item": "https://www.example.com/guides/" },
      { "@type": "ListItem", "position": 3, "name": "Product schema" }
    ]
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Example Outdoor Co.",
    "logo": "https://www.example.com/images/logo.png",
  }
  </script>
</head>
<body>
  <h1>How to add product schema</h1>
</body>
</html>
`;

const SAMPLES = [
    { id: 'jsonld', label: 'JSON-LD for a product page', text: JSON.stringify(productJsonLd, null, 2) },
    { id: 'gsc', label: 'Search Console API response', text: JSON.stringify(searchConsoleResponse, null, 2) },
    { id: 'html', label: 'Page source with JSON-LD', text: pageSourceSample },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Analysis =
    | { kind: 'empty' }
    | { kind: 'ok'; value: JsonValue; stats: JsonStats; bytes: number }
    | { kind: 'error'; error: JsonParseError; jsonLdCount: number; jsonLines: JsonArray | null; looksLikeHtml: boolean };

interface GridState {
    value: JsonValue;
    stats: JsonStats;
    bytes: number;
}

interface NoticeLine {
    text: string;
    tone: 'info' | 'warning';
}

function analyse(text: string): Analysis {
    if (!text.trim()) return { kind: 'empty' };
    try {
        const value = parseJson(text);
        return { kind: 'ok', value, stats: computeStats(value), bytes: utf8Length(text) };
    } catch (e) {
        const error = e instanceof JsonParseError ? e : new JsonParseError(e instanceof Error ? e.message : 'Invalid JSON', text, 0);
        const jsonLdCount = countJsonLdBlocks(text);
        return {
            kind: 'error',
            error,
            jsonLdCount,
            jsonLines: jsonLdCount ? null : parseJsonLines(text),
            looksLikeHtml: /^\s*</.test(text),
        };
    }
}

function plural(n: number, word: string): string {
    return `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
}

function errorText(e: unknown): string {
    if (e instanceof JsonParseError) return `${e.reason} (line ${e.line}, column ${e.column}).`;
    return e instanceof Error ? e.message : 'Invalid JSON.';
}

function readStored(storageKey: string | null, name: string): string | null {
    if (!storageKey || typeof window === 'undefined') return null;
    try {
        return window.localStorage.getItem(`${storageKey}:${name}`);
    } catch {
        return null;
    }
}

function writeStored(storageKey: string | null, name: string, value: string | null): void {
    if (!storageKey || typeof window === 'undefined') return;
    try {
        if (value === null) window.localStorage.removeItem(`${storageKey}:${name}`);
        else window.localStorage.setItem(`${storageKey}:${name}`, value);
    } catch {
        // Storage can be full or blocked (private browsing). Nothing else depends on it.
    }
}

async function copyText(text: string): Promise<boolean> {
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Fall back below (e.g. the page isn't served over HTTPS).
    }
    const previous = document.activeElement as HTMLElement | null;
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    let ok = false;
    try {
        ok = document.execCommand('copy');
    } catch {
        ok = false;
    }
    helper.remove();
    previous?.focus();
    return ok;
}

function downloadText(text: string, filename: string, type: string): void {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function useDebouncedValue<T>(value: T, delay: number): T {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const id = window.setTimeout(() => setDebounced(value), delay);
        return () => window.clearTimeout(id);
    }, [value, delay]);
    return debounced;
}

function useMediaQuery(query: string): boolean {
    const [matches, setMatches] = useState(() => {
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            return window.matchMedia(query).matches;
        }
        return false;
    });
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
        const mql = window.matchMedia(query);
        setMatches(mql.matches);
        const onChange = () => setMatches(mql.matches);
        mql.addEventListener?.('change', onChange);
        return () => mql.removeEventListener?.('change', onChange);
    }, [query]);
    return matches;
}

const buttonClass =
    'px-2 py-0.5 text-[11px] whitespace-nowrap rounded bg-white/5 hover:bg-white/10 border border-white/10 transition-colors ' +
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70 disabled:opacity-40 disabled:pointer-events-none';
const selectClass = `${buttonClass} [color-scheme:dark] cursor-pointer`;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface JsonGridViewProps {
    /** Link shown above the title. Pass null to hide it. */
    backHref?: string | null;
    backLabel?: string;
    /** Prefix for remembering the last input in localStorage. Pass null to turn it off. */
    storageKey?: string | null;
}

export function JsonGridView({ backHref = null, backLabel = 'Back to Tools', storageKey = 'json-grid-view' }: JsonGridViewProps) {
    const id = useId();
    const [input, setInput] = useState<string>(() => {
        const storedInput = readStored(storageKey, 'input');
        if (storedInput && storedInput.trim()) {
            return storedInput;
        }
        return SAMPLES[0].text;
    });
    const [viewMode, setViewMode] = useState<'split' | 'input' | 'output'>('split');
    const isWide = useMediaQuery('(min-width: 1024px)');
    const [splitPercent, setSplitPercent] = useState<number>(() => {
        const storedSplit = readStored(storageKey, 'splitPercent');
        if (storedSplit) {
            const val = parseFloat(storedSplit);
            if (!Number.isNaN(val) && val >= 15 && val <= 85) {
                return val;
            }
        }
        return 50;
    });
    const [isResizing, setIsResizing] = useState(false);
    const [status, setStatus] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
    const [notice, setNotice] = useState<NoticeLine[] | null>(null);
    const [gridState, setGridState] = useState<GridState | null>(null);
    const [selectedPath, setSelectedPath] = useState<JsonPath | null>(null);
    const [pathFormat, setPathFormat] = useState<PathFormat>(() => {
        const storedFormat = readStored(storageKey, 'pathFormat');
        if (storedFormat === 'jsonpath' || storedFormat === 'jq') {
            return storedFormat;
        }
        return 'js';
    });
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState<{ matches: SearchMatch[]; truncated: boolean }>({ matches: [], truncated: false });
    const [activeMatch, setActiveMatch] = useState(-1);
    const [isDragging, setIsDragging] = useState(false);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const outputRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const gridRef = useRef<JSONGrid | null>(null);
    const gridValueRef = useRef<JsonValue | undefined>(undefined);
    const workspaceRef = useRef<HTMLDivElement>(null);
    const statusTimer = useRef<number>();
    const resetViewRef = useRef(true);
    const escapePressedRef = useRef(false);
    const lastSearchedRef = useRef('');

    const debouncedInput = useDebouncedValue(input, input.length > 100_000 ? 400 : 150);
    const analysis = useMemo(() => analyse(debouncedInput), [debouncedInput]);
    const analysisRef = useRef(analysis);
    analysisRef.current = analysis;
    const debouncedQuery = useDebouncedValue(query, 200);

    // -- Status messages ------------------------------------------------------

    const showStatus = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
        window.clearTimeout(statusTimer.current);
        setStatus({ text, tone });
        statusTimer.current = window.setTimeout(() => setStatus(null), tone === 'error' ? 6000 : 2500);
    }, []);

    useEffect(() => () => window.clearTimeout(statusTimer.current), []);

    // -- Grid -----------------------------------------------------------------

    const exportCsvAt = useCallback((path: JsonPath) => {
        const root = gridValueRef.current;
        const value = root === undefined ? undefined : getAtPath(root, path);
        if (!Array.isArray(value)) return;
        const lastKey = [...path].reverse().find((seg): seg is string => typeof seg === 'string');
        const name = (lastKey ?? 'data').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'data';
        downloadText(toCsv(value), `${name}.csv`, 'text/csv;charset=utf-8');
        showStatus(`Exported ${plural(value.length, 'row')} to ${name}.csv`);
    }, [showStatus]);

    const exportCsvRef = useRef(exportCsvAt);
    exportCsvRef.current = exportCsvAt;

    // Declared before the effect below so the grid exists when data first arrives.
    useEffect(() => {
        const container = outputRef.current;
        if (!container) return;
        const grid = new JSONGrid(container, {
            onSelect: (path) => setSelectedPath(path),
            onExportCsv: (path) => exportCsvRef.current(path),
        });
        gridRef.current = grid;

        // Immediately populate grid on mount if analysis is valid
        const current = analysisRef.current;
        if (current.kind === 'ok') {
            grid.setData(current.value, { preserveState: false });
            gridValueRef.current = current.value;
            setGridState({ value: current.value, stats: current.stats, bytes: current.bytes });
            resetViewRef.current = false;
        }

        return () => {
            grid.destroy();
            gridRef.current = null;
        };
    }, []);

    useEffect(() => {
        const grid = gridRef.current;
        if (!grid) return;
        if (analysis.kind === 'ok') {
            const reset = resetViewRef.current;
            grid.setData(analysis.value, { preserveState: !reset });
            if (reset) {
                setSelectedPath(null);
                setActiveMatch(-1);
                lastSearchedRef.current = '';
            }
            resetViewRef.current = false;
            gridValueRef.current = analysis.value;
            setGridState({ value: analysis.value, stats: analysis.stats, bytes: analysis.bytes });
        } else if (analysis.kind === 'empty' || resetViewRef.current) {
            // A newly loaded document that isn't valid JSON shouldn't sit next to the old grid.
            grid.clear();
            gridValueRef.current = undefined;
            setGridState(null);
            setSelectedPath(null);
        }
        // While typing, an error keeps the last valid grid on screen, marked as out of date.
    }, [analysis]);

    const selectedValue = useMemo(
        () => (selectedPath && gridState ? getAtPath(gridState.value, selectedPath) : undefined),
        [selectedPath, gridState],
    );

    useEffect(() => {
        if (selectedPath && gridState && selectedValue === undefined) {
            setSelectedPath(null);
            gridRef.current?.select(null, false);
        }
    }, [selectedPath, gridState, selectedValue]);

    const clearSelection = () => {
        setSelectedPath(null);
        gridRef.current?.select(null, false);
    };

    // -- Search -----------------------------------------------------------------

    const revealMatch = useCallback((matches: SearchMatch[], index: number) => {
        const grid = gridRef.current;
        if (!grid || matches.length === 0) return;
        const i = ((index % matches.length) + matches.length) % matches.length;
        const match = matches[i];
        const element = grid.reveal(match.path, match.kind);
        grid.setActiveMatch(match);
        element?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
        setActiveMatch(i);
    }, []);

    const stepMatch = (delta: 1 | -1) => {
        const count = search.matches.length;
        if (count === 0) return;
        const next = activeMatch < 0 ? (delta === 1 ? 0 : count - 1) : activeMatch + delta;
        revealMatch(search.matches, next);
    };

    useEffect(() => {
        const grid = gridRef.current;
        if (!grid) return;
        if (!debouncedQuery.trim() || !gridState) {
            setSearch({ matches: [], truncated: false });
            grid.setMatches([]);
            grid.setActiveMatch(null);
            setActiveMatch(-1);
            lastSearchedRef.current = debouncedQuery;
            return;
        }
        const result = findMatches(gridState.value, debouncedQuery, SEARCH_LIMIT);
        setSearch(result);
        grid.setMatches(result.matches);
        if (debouncedQuery !== lastSearchedRef.current) {
            lastSearchedRef.current = debouncedQuery;
            revealMatch(result.matches, 0);
        } else {
            // The data changed under an existing search: keep highlights, don't jump.
            setActiveMatch((i) => Math.min(i, result.matches.length - 1));
        }
    }, [debouncedQuery, gridState, revealMatch]);

    // Press / anywhere outside a text field to search.
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
            e.preventDefault();
            if (viewMode === 'input') setViewMode('split');
            requestAnimationFrame(() => searchInputRef.current?.focus());
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [viewMode]);

    // -- Editor -------------------------------------------------------------------

    const loadDocument = useCallback((rawText: string, message?: string) => {
        // Textareas store line breaks as \n; matching that keeps error positions accurate.
        const text = rawText.replace(/\r\n?/g, '\n');
        setSelectedPath(null);
        setActiveMatch(-1);
        lastSearchedRef.current = '';
        gridRef.current?.select(null, false);

        // Update input state and sync editor directly
        setInput(text);
        if (textareaRef.current) {
            textareaRef.current.value = text;
            textareaRef.current.scrollTop = 0;
            textareaRef.current.setSelectionRange(0, 0);
        }

        // Immediately parse and load data into the grid without waiting on typing debounces
        const freshAnalysis = analyse(text);
        const grid = gridRef.current;
        if (grid) {
            if (freshAnalysis.kind === 'ok') {
                grid.setData(freshAnalysis.value, { preserveState: false });
                gridValueRef.current = freshAnalysis.value;
                setGridState({ value: freshAnalysis.value, stats: freshAnalysis.stats, bytes: freshAnalysis.bytes });
            } else {
                grid.clear();
                gridValueRef.current = undefined;
                setGridState(null);
            }
        }
        resetViewRef.current = false;

        if (message) showStatus(message);
    }, [showStatus]);

    const onEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Escape') {
            escapePressedRef.current = true;
            return;
        }
        if (e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && !escapePressedRef.current) {
            e.preventDefault();
            let ok = false;
            try {
                ok = document.execCommand('insertText', false, '  ');
            } catch {
                ok = false;
            }
            if (!ok) {
                const ta = e.currentTarget;
                const { selectionStart: start, selectionEnd: end, value } = ta;
                setInput(value.slice(0, start) + '  ' + value.slice(end));
                requestAnimationFrame(() => ta.setSelectionRange(start + 2, start + 2));
            }
        }
        escapePressedRef.current = false;
    };

    const goToError = useCallback((position: number) => {
        if (viewMode === 'output') setViewMode('split');
        requestAnimationFrame(() => {
            const ta = textareaRef.current;
            if (!ta) return;
            const pos = Math.min(position, ta.value.length);
            const line = ta.value.slice(0, pos).split('\n').length;
            const lineHeight = parseFloat(getComputedStyle(ta).lineHeight) || 19.5;
            ta.scrollTop = Math.max(0, (line - 1) * lineHeight - ta.clientHeight / 3);
            ta.focus();
            ta.setSelectionRange(pos, Math.min(pos + 1, ta.value.length));
        });
    }, [viewMode]);

    // -- Toolbar actions ------------------------------------------------------------

    const reformat = (indent: number, done: string, action: string) => {
        let value: JsonValue;
        try {
            value = parseJson(input);
        } catch (e) {
            showStatus(`${action} needs valid JSON. ${errorText(e)}`, 'error');
            return;
        }
        const text = stringifyJson(value, indent);
        loadDocument(text, done);
    };

    const copyJson = async () => {
        let value: JsonValue;
        try {
            value = parseJson(input);
        } catch (e) {
            showStatus(`Copy needs valid JSON. ${errorText(e)}`, 'error');
            return;
        }
        const ok = await copyText(stringifyJson(value, 2));
        showStatus(ok ? 'Copied formatted JSON' : 'Copying failed. The browser blocked clipboard access.', ok ? 'ok' : 'error');
    };

    const clearAll = () => {
        if (!input) return;
        setNotice(null);
        loadDocument('', 'Cleared');
    };

    const extractFrom = useCallback((html: string, sourceName?: string) => {
        const blocks = extractJsonLd(html);
        if (blocks.length === 0) {
            showStatus('No JSON-LD found. It lives in <script type="application/ld+json"> tags in the page source.', 'error');
            return;
        }
        const valid = blocks.filter((b) => b.value !== undefined);
        const lines: NoticeLine[] = [];
        if (valid.length) {
            const types = [...new Set(valid.flatMap((b) => b.types))];
            lines.push({
                tone: 'info',
                text: `Extracted ${plural(valid.length, 'JSON-LD block')}${sourceName ? ` from ${sourceName}` : ''}${types.length ? `: ${types.join(', ')}` : ''}.`,
            });
        }
        for (const block of blocks) {
            if (!block.error) continue;
            lines.push({
                tone: 'warning',
                text: `Block ${block.index} of ${blocks.length} is not valid JSON${valid.length ? ', so it was left out' : ''}. ${block.error.reason} (line ${block.errorLine}, column ${block.errorColumn} of the page source).`,
            });
        }
        setNotice(lines);
        if (valid.length) {
            const result = valid.length === 1 ? valid[0].value! : valid.map((b) => b.value!);
            loadDocument(stringifyJson(result, 2));
        }
    }, [loadDocument, showStatus]);

    const convertJsonLines = (records: JsonArray) => {
        setNotice([{ tone: 'info', text: `Converted ${plural(records.length, 'JSON line')} into a list.` }]);
        loadDocument(stringifyJson(records, 2));
    };

    const loadFile = useCallback(async (file: File) => {
        if (file.size > MAX_FILE_BYTES) {
            showStatus(`${file.name} is ${formatBytes(file.size)}. Files over 50 MB are too large to open in the browser.`, 'error');
            return;
        }
        let text: string;
        try {
            text = (await file.text()).replace(/\r\n?/g, '\n');
        } catch {
            showStatus(`Couldn't read ${file.name}.`, 'error');
            return;
        }
        if ((/\.html?$/i.test(file.name) || file.type === 'text/html') && countJsonLdBlocks(text)) {
            extractFrom(text, file.name);
            return;
        }
        if (/\.(jsonl|ndjson)$/i.test(file.name)) {
            const records = parseJsonLines(text);
            if (records) {
                setNotice([{ tone: 'info', text: `Opened ${file.name} and converted ${plural(records.length, 'JSON line')} into a list.` }]);
                loadDocument(stringifyJson(records, 2));
                return;
            }
        }
        setNotice(null);
        loadDocument(text, `Opened ${file.name} (${formatBytes(file.size)})`);
    }, [extractFrom, loadDocument, showStatus]);

    const loadSample = (sampleId: string) => {
        const sample = SAMPLES.find((s) => s.id === sampleId);
        if (!sample) return;
        setNotice(null);
        if (sample.id === 'html') {
            extractFrom(sample.text, 'sample HTML');
            return;
        }
        loadDocument(sample.text, `Loaded sample: ${sample.label}`);
    };

    const expandAll = () => {
        const result = gridRef.current?.expandAll();
        if (result?.truncated) showStatus('Opened as much as fits. Use search to jump to anything still closed.');
    };

    const openLevels = (levels: number) => {
        const result = gridRef.current?.expandToDepth(levels);
        if (result?.truncated) showStatus('Opened as much as fits. Use search to jump to anything still closed.');
    };

    const pathText = selectedPath ? formatPath(selectedPath, pathFormat) : '';

    const copyPath = async () => {
        const ok = await copyText(pathText);
        showStatus(ok ? 'Copied path' : 'Copying failed. The browser blocked clipboard access.', ok ? 'ok' : 'error');
    };

    const copyValue = async () => {
        if (selectedValue === undefined) return;
        const text = typeof selectedValue === 'string' ? selectedValue : stringifyJson(selectedValue, 2);
        const ok = await copyText(text);
        showStatus(ok ? 'Copied value' : 'Copying failed. The browser blocked clipboard access.', ok ? 'ok' : 'error');
    };

    // -- Persistence ------------------------------------------------------------------

    const inputToSave = useDebouncedValue(input, 800);
    useEffect(() => {
        writeStored(storageKey, 'input', inputToSave.length <= STORAGE_LIMIT ? inputToSave : null);
    }, [inputToSave, storageKey]);

    useEffect(() => {
        writeStored(storageKey, 'pathFormat', pathFormat);
    }, [pathFormat, storageKey]);

    const splitPercentToSave = useDebouncedValue(splitPercent, 400);
    useEffect(() => {
        writeStored(
            storageKey,
            'splitPercent',
            Math.abs(splitPercentToSave - 50) < 0.5 ? null : splitPercentToSave.toFixed(2)
        );
    }, [splitPercentToSave, storageKey]);

    const onResizerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const container = workspaceRef.current;
        if (!container) return;

        setIsResizing(true);
        const target = e.currentTarget;
        try {
            target.setPointerCapture(e.pointerId);
        } catch {
            // pointer capture fallback
        }

        const prevCursor = document.body.style.cursor;
        const prevUserSelect = document.body.style.userSelect;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';

        const updateSplit = (clientX: number) => {
            const rect = container.getBoundingClientRect();
            if (rect.width <= 0) return;
            const minPx = Math.max(160, rect.width * 0.15);
            const maxPx = Math.min(rect.width - 160, rect.width * 0.85);
            const clampedX = Math.min(maxPx, Math.max(minPx, clientX - rect.left));
            const newPercent = (clampedX / rect.width) * 100;
            setSplitPercent(newPercent);
        };

        const onPointerMove = (moveEvent: PointerEvent) => {
            updateSplit(moveEvent.clientX);
        };

        const onPointerUp = (upEvent: PointerEvent) => {
            cleanup(upEvent);
        };

        const onKeyDown = (keyEvent: KeyboardEvent) => {
            if (keyEvent.key === 'Escape') {
                cleanup();
            }
        };

        function cleanup(upEvent?: PointerEvent) {
            setIsResizing(false);
            document.body.style.cursor = prevCursor;
            document.body.style.userSelect = prevUserSelect;
            try {
                if (upEvent && target.hasPointerCapture(upEvent.pointerId)) {
                    target.releasePointerCapture(upEvent.pointerId);
                }
            } catch {
                // ignore
            }
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
            window.removeEventListener('keydown', onKeyDown);
        }

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('keydown', onKeyDown);
    };

    const onResizerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const step = e.shiftKey ? 5 : 2;
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setSplitPercent((prev) => Math.max(15, prev - step));
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setSplitPercent((prev) => Math.min(85, prev + step));
        } else if (e.key === 'Home') {
            e.preventDefault();
            setSplitPercent(15);
        } else if (e.key === 'End') {
            e.preventDefault();
            setSplitPercent(85);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSplitPercent(50);
        }
    };

    // -- Rendering ----------------------------------------------------------------------

    const panelId = (panel: 'input' | 'output') => `${id}-panel-${panel}`;

    const isSplit = viewMode === 'split';
    const showInput = isSplit || viewMode === 'input';
    const showOutput = isSplit || viewMode === 'output';

    const searchSummary = !debouncedQuery.trim()
        ? ''
        : search.matches.length === 0
            ? 'No matches'
            : activeMatch >= 0
                ? `${(activeMatch + 1).toLocaleString()} of ${search.matches.length.toLocaleString()}${search.truncated ? '+' : ''}`
                : `${search.matches.length.toLocaleString()}${search.truncated ? '+' : ''} matches`;

    const isStale = analysis.kind === 'error' && gridState !== null;
    const canExportSelection = Array.isArray(selectedValue) && selectedValue.some(isPlainObject);
    const otherPane = 'on the left';

    const inputError = analysis.kind === 'error' && (
        <div className="text-[11px] sm:text-xs">
            {analysis.jsonLdCount > 0 ? (
                <p className="text-white/80">
                    This looks like a page's HTML source with {plural(analysis.jsonLdCount, 'JSON-LD block')}.{' '}
                    <button type="button" className={`${buttonClass} ml-1`} onClick={() => extractFrom(input)}>
                        Extract JSON-LD
                    </button>
                </p>
            ) : analysis.jsonLines ? (
                <p className="text-white/80">
                    This looks like JSON Lines, with one record per line ({analysis.jsonLines.length.toLocaleString()} records).{' '}
                    <button type="button" className={`${buttonClass} ml-1`} onClick={() => convertJsonLines(analysis.jsonLines!)}>
                        Convert to a list
                    </button>
                </p>
            ) : (
                <p className="font-mono text-red-400">
                    ⚠ {analysis.error.reason}. Line {analysis.error.line}, column {analysis.error.column}.{' '}
                    <button
                        type="button"
                        className="underline underline-offset-2 hover:text-red-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70"
                        onClick={() => goToError(analysis.error.position)}
                    >
                        Go to error
                    </button>
                    {analysis.looksLikeHtml && (
                        <span className="block mt-1 font-sans text-white/60">
                            This looks like HTML, but it has no JSON-LD script blocks to extract.
                        </span>
                    )}
                </p>
            )}
        </div>
    );

    return (
        <div className="flex flex-col flex-1 w-full min-h-dvh text-white font-sans selection:bg-white selection:text-black relative bg-black">
            {/* SMALL VIEWPORTS (< 1024px): Desktop Required Notice */}
            <div className="flex lg:hidden flex-1 w-full flex-col justify-center px-6 py-6 sm:py-8">
                <main className="w-full max-w-[1600px] mx-auto flex flex-col justify-center">
                    <section className="my-auto">
                        <p className="font-mono text-xs sm:text-sm mb-3 sm:mb-4 flex items-center gap-2 text-white/50">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden="true" />
                            Access Denied
                        </p>
                        <h1 className="m-0 text-[clamp(2.25rem,6vw,3.75rem)] leading-[1.08] tracking-tight font-medium mb-3 sm:mb-4">
                            Desktop Required<br />
                            <span className="text-white/40">Screen size not supported.</span>
                        </h1>
                        <p className="m-0 max-w-[50ch] text-sm sm:text-base text-white/60 leading-relaxed mb-6 sm:mb-8">
                            The JSON Grid Viewer is engineered specifically for desktop displays with high-density viewports, multi-column analysis and side-by-side editing. Please reopen this tool on a desktop or laptop device.
                        </p>

                        <div className="flex flex-wrap gap-3">
                            {backHref && (
                                <a
                                    href={backHref}
                                    className="inline-flex items-center justify-center px-8 py-3.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-white text-sm font-medium transition-all duration-300 backdrop-blur-md group"
                                >
                                    {backLabel || 'Back to Tools'}
                                </a>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    const dialog = document.getElementById('about-dialog') as HTMLDialogElement | null;
                                    if (dialog && !dialog.open) dialog.showModal();
                                }}
                                className="inline-flex items-center justify-center px-8 py-3.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-white text-sm font-medium transition-all duration-300 backdrop-blur-md group"
                            >
                                About this tool
                            </button>
                        </div>
                    </section>
                </main>
            </div>

            {/* DESKTOP APPLICATION (>= 1024px): Full Viewport Studio */}
            <div className="hidden lg:flex flex-1 w-full h-dvh min-h-[560px] flex-col overflow-hidden relative p-0 m-0">
                <main className="flex-1 w-full h-full flex flex-col overflow-hidden relative p-0 m-0">
                    {/* App Studio Card - Full width & height between site header and footer */}
                    <div className="w-full flex-1 h-full flex flex-col overflow-hidden bg-white/[0.02] backdrop-blur-md">
                        {/* App Header Bar (H1 integrated inside the app) */}
                        <header className="border-b border-white/10 bg-white/[0.03] px-3 sm:px-4 py-1.5 sm:py-2 flex items-center justify-between gap-2.5 flex-wrap flex-shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                            {backHref && (
                                <a
                                    href={backHref}
                                    className="inline-flex items-center gap-1.5 text-[11px] font-mono text-white/60 hover:text-white transition-colors px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 flex-shrink-0 mr-1"
                                    title={backLabel}
                                >
                                    <span aria-hidden="true">←</span>
                                    <span>{backLabel}</span>
                                </a>
                            )}
                            <div className="flex items-baseline gap-2 min-w-0">
                                <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white m-0 whitespace-nowrap">
                                    JSON Grid View
                                </h1>
                                {gridState ? (
                                    <span className="hidden sm:inline-flex items-center text-[11px] font-mono text-white/50 border-l border-white/10 pl-2 whitespace-nowrap">
                                        {formatBytes(gridState.bytes)}, {plural(gridState.stats.values, 'value')}, {plural(gridState.stats.maxDepth, 'level')} deep
                                    </span>
                                ) : (
                                    <span className="hidden md:inline-block text-[11px] text-white/40">
                                        Interactive JSON & JSON-LD Explorer
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* View Mode Switcher */}
                        <div className="flex items-center gap-2">
                            <div role="group" aria-label="View mode" className="flex items-center bg-white/5 p-0.5 rounded-lg border border-white/10">
                                <button
                                    type="button"
                                    aria-pressed={viewMode === 'split'}
                                    onClick={() => setViewMode('split')}
                                    className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
                                        viewMode === 'split' ? 'bg-white text-black shadow-sm' : 'text-white/70 hover:text-white'
                                    }`}
                                >
                                    Split View
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={viewMode === 'input'}
                                    onClick={() => {
                                        setViewMode('input');
                                        setTimeout(() => textareaRef.current?.focus(), 0);
                                    }}
                                    className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
                                        viewMode === 'input' ? 'bg-white text-black shadow-sm' : 'text-white/70 hover:text-white'
                                    }`}
                                >
                                    Editor
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={viewMode === 'output'}
                                    onClick={() => setViewMode('output')}
                                    className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
                                        viewMode === 'output' ? 'bg-white text-black shadow-sm' : 'text-white/70 hover:text-white'
                                    }`}
                                >
                                    Grid
                                </button>
                            </div>
                        </div>

                        {/* Status notification & About button */}
                        <div className="flex items-center gap-2 min-w-0">
                            <button
                                type="button"
                                id="btn-about"
                                onClick={() => {
                                    const dialog = document.getElementById('about-dialog') as HTMLDialogElement | null;
                                    if (dialog && !dialog.open) dialog.showModal();
                                }}
                                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/70 hover:text-white transition-colors px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex-shrink-0"
                                aria-label="About JSON Grid View"
                                aria-haspopup="dialog"
                            >
                                <svg className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                                <span>About</span>
                            </button>
                            <div role="status" aria-live="polite" className="min-w-0">
                                {status && (
                                    <span
                                        className={`inline-block text-[11px] font-mono px-2 py-0.5 rounded border ${
                                            status.tone === 'ok'
                                                ? 'text-emerald-400 bg-emerald-950/60 border-emerald-800'
                                                : 'text-red-300 bg-red-950/60 border-red-800'
                                        }`}
                                    >
                                        {status.text}
                                    </span>
                                )}
                            </div>
                        </div>
                    </header>

                    {/* Notice bar across workspace if active */}
                    {notice && (
                        <div className="flex items-start justify-between gap-4 border-b border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-[11px] flex-shrink-0">
                            <div className="space-y-1">
                                {notice.map((line, i) => (
                                    <p key={i} className={line.tone === 'warning' ? 'text-amber-300' : 'text-white/80'}>
                                        {line.text}
                                    </p>
                                ))}
                            </div>
                            <button
                                type="button"
                                aria-label="Dismiss"
                                onClick={() => setNotice(null)}
                                className="text-white/50 hover:text-white px-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70 rounded"
                            >
                                ✕
                            </button>
                        </div>
                    )}

                    {/* Workspace Panels */}
                    <div
                        ref={workspaceRef}
                        className={`flex-1 min-h-0 relative ${
                            isSplit ? 'flex flex-row overflow-hidden items-stretch' : 'flex flex-col'
                        } ${isResizing ? 'select-none cursor-col-resize' : ''}`}
                    >
                        {/* INPUT PANEL */}
                        <section
                            id={panelId('input')}
                            role="region"
                            aria-labelledby={`${id}-heading-input`}
                            style={isSplit ? { width: `calc(${splitPercent}% - 4px)` } : undefined}
                            className={`${
                                showInput ? 'flex flex-col min-w-0 min-h-0 self-stretch' : 'hidden'
                            } ${isSplit ? 'flex-shrink-0' : 'flex-1 w-full'} ${
                                isResizing ? 'pointer-events-none select-none' : ''
                            }`}
                        >
                            {/* Panel Header Toolbar */}
                            <div className="h-9 sm:h-10 border-b border-white/10 px-2.5 sm:px-3 flex items-center justify-between gap-2 bg-white/[0.02] flex-shrink-0 min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                    <h2 id={`${id}-heading-input`} className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                                        Input
                                    </h2>
                                    <span className="text-[10px] font-mono text-white/40">
                                        {input.length > 0 ? `${input.length.toLocaleString()} chars` : 'empty'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <button type="button" className={buttonClass} onClick={() => fileInputRef.current?.click()}>
                                        Open file
                                    </button>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        className="hidden"
                                        accept=".json,.jsonld,.jsonl,.ndjson,.txt,.html,.htm,application/json,application/ld+json,text/html,text/plain"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) void loadFile(file);
                                            e.target.value = '';
                                        }}
                                    />
                                    <select
                                        value=""
                                        aria-label="Load a sample"
                                        className={selectClass}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (val) loadSample(val);
                                        }}
                                    >
                                        <option value="" disabled>
                                            Samples
                                        </option>
                                        {SAMPLES.map((sample) => (
                                            <option key={sample.id} value={sample.id}>
                                                {sample.label}
                                            </option>
                                        ))}
                                    </select>
                                    <button type="button" className={buttonClass} onClick={() => reformat(2, 'Prettified', 'Prettify')}>
                                        Prettify
                                    </button>
                                    <button type="button" className={buttonClass} onClick={() => reformat(0, 'Minified', 'Minify')}>
                                        Minify
                                    </button>
                                    <button type="button" className={buttonClass} onClick={copyJson}>
                                        Copy
                                    </button>
                                    <button type="button" className={buttonClass} onClick={clearAll}>
                                        Clear
                                    </button>
                                </div>
                            </div>

                            {/* Panel Editor Body */}
                            <div
                                className={`jg-editor flex-1 min-h-0 relative overflow-hidden bg-black/60 transition-colors ${
                                    isDragging ? 'ring-2 ring-inset ring-white/60' : ''
                                }`}
                                onDragOver={(e) => {
                                    if (!e.dataTransfer.types.includes('Files')) return;
                                    e.preventDefault();
                                    setIsDragging(true);
                                }}
                                onDragLeave={(e) => {
                                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
                                }}
                                onDrop={(e) => {
                                    const file = e.dataTransfer.files[0];
                                    if (!file) return;
                                    e.preventDefault();
                                    setIsDragging(false);
                                    void loadFile(file);
                                }}
                            >
                                <textarea
                                    ref={textareaRef}
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={onEditorKeyDown}
                                    aria-label="JSON input"
                                    aria-describedby={`${id}-editor-help`}
                                    aria-invalid={analysis.kind === 'error'}
                                    placeholder="Paste JSON, JSON-LD or a page's HTML source here, or drop a file"
                                    spellCheck={false}
                                    autoCapitalize="off"
                                    autoComplete="off"
                                    autoCorrect="off"
                                    className="jg-editor-layer jg-editor-input"
                                />
                                {isDragging && (
                                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/75 text-sm text-white">
                                        Drop to open the file
                                    </div>
                                )}
                            </div>

                            {/* Panel Footer */}
                            <div className="h-8 sm:h-9 border-t border-white/10 px-3 flex items-center justify-between text-[11px] bg-white/[0.02] flex-shrink-0">
                                <div id={`${id}-editor-help`} className="min-w-0 flex-1 mr-3">
                                    {inputError || (
                                        <p className="text-[11px] text-white/40">
                                            Tab inserts two spaces. Press Esc, then Tab, to move out of the editor.
                                        </p>
                                    )}
                                </div>
                                <div className="text-[10px] font-mono text-white/40 flex items-center gap-2 flex-shrink-0">
                                    {analysis.kind === 'ok' && <span className="text-emerald-400">Valid JSON</span>}
                                    {analysis.kind === 'error' && <span className="text-red-400">Invalid</span>}
                                </div>
                            </div>
                        </section>

                        {/* DRAGGABLE DIVIDER (Split mode only) */}
                        {isSplit && (
                            <div
                                role="separator"
                                tabIndex={0}
                                aria-orientation="vertical"
                                aria-valuenow={Math.round(splitPercent)}
                                aria-valuemin={15}
                                aria-valuemax={85}
                                aria-label="Resize panels"
                                title="Drag to resize panels (Double-click to reset to 50%)"
                                onPointerDown={onResizerPointerDown}
                                onDoubleClick={() => setSplitPercent(50)}
                                onKeyDown={onResizerKeyDown}
                                className={`relative z-20 flex w-2 flex-shrink-0 cursor-col-resize select-none items-center justify-center touch-none outline-none group focus-visible:ring-1 focus-visible:ring-white/50 focus-visible:ring-inset transition-colors ${
                                    isResizing ? 'bg-white/10' : 'hover:bg-white/5'
                                }`}
                            >
                                <div
                                    className={`h-full w-px transition-colors ${
                                        isResizing ? 'bg-white/60' : 'bg-white/10 group-hover:bg-white/40'
                                    }`}
                                />
                                <div
                                    className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-1 rounded-full transition-all ${
                                        isResizing
                                            ? 'bg-white scale-y-110 shadow-[0_0_8px_rgba(255,255,255,0.4)]'
                                            : 'bg-white/20 group-hover:bg-white/60'
                                    }`}
                                />
                            </div>
                        )}

                        {/* OUTPUT PANEL */}
                        <section
                            id={panelId('output')}
                            role="region"
                            aria-labelledby={`${id}-heading-output`}
                            className={`${
                                showOutput ? 'flex flex-col min-w-0 min-h-0 self-stretch overflow-hidden' : 'hidden'
                            } flex-1 ${isSplit ? '' : 'w-full'} ${
                                isResizing ? 'pointer-events-none select-none' : ''
                            }`}
                        >
                            {/* Panel Header Toolbar */}
                            <div className="h-9 sm:h-10 border-b border-white/10 px-2.5 sm:px-3 flex items-center justify-between gap-2 bg-white/[0.02] flex-shrink-0 min-w-0">
                                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 mr-2">
                                    <h2 id={`${id}-heading-output`} className="text-[11px] font-semibold uppercase tracking-wider text-white/70 flex-shrink-0">
                                        Output
                                    </h2>
                                    <div className="flex items-center gap-1 min-w-0">
                                        <input
                                            ref={searchInputRef}
                                            type="search"
                                            value={query}
                                            onChange={(e) => setQuery(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    stepMatch(e.shiftKey ? -1 : 1);
                                                } else if (e.key === 'Escape') {
                                                    setQuery('');
                                                }
                                            }}
                                            placeholder="Search keys and values"
                                            aria-label="Search keys and values"
                                            className="w-24 sm:w-28 lg:w-36 px-2 py-0.5 text-[11px] rounded bg-white/5 border border-white/10 placeholder:text-white/40 outline-none focus:border-white/50 min-w-[4.5rem]"
                                        />
                                        {searchSummary && (
                                            <span className="text-[11px] text-white/50 tabular-nums whitespace-nowrap px-1" aria-live="polite">
                                                {searchSummary}
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            className={buttonClass}
                                            aria-label="Previous match"
                                            disabled={search.matches.length === 0}
                                            onClick={() => stepMatch(-1)}
                                        >
                                            ↑
                                        </button>
                                        <button
                                            type="button"
                                            className={buttonClass}
                                            aria-label="Next match"
                                            disabled={search.matches.length === 0}
                                            onClick={() => stepMatch(1)}
                                        >
                                            ↓
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <button type="button" className={buttonClass} disabled={!gridState} onClick={expandAll}>
                                        Expand all
                                    </button>
                                    <button type="button" className={buttonClass} disabled={!gridState} onClick={() => gridRef.current?.collapseAll()}>
                                        Collapse all
                                    </button>
                                    <select
                                        value=""
                                        aria-label="Open a number of levels"
                                        className={selectClass}
                                        disabled={!gridState}
                                        onChange={(e) => openLevels(Number(e.target.value))}
                                    >
                                        <option value="" disabled>
                                            Open levels
                                        </option>
                                        {[1, 2, 3, 4, 5].map((n) => (
                                            <option key={n} value={n}>
                                                {plural(n, 'level')}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Panel Grid Body */}
                            <div className="flex-1 min-h-0 relative overflow-hidden p-2.5 sm:p-3 bg-black/40 flex flex-col">
                                {isStale && (
                                    <p className="mb-2 text-[11px] text-amber-300 flex-shrink-0">
                                        Showing the last valid version. Fix the error {otherPane} to update the grid.
                                    </p>
                                )}
                                {analysis.kind === 'error' && !gridState && (
                                    <div className="mb-3 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-300 flex-shrink-0">
                                        {analysis.jsonLdCount > 0 || analysis.jsonLines
                                             ? `This isn't JSON yet. Use the button ${otherPane} to convert it.`
                                            : `The input isn't valid JSON: ${errorText(analysis.error)}`}{' '}
                                        {analysis.jsonLdCount === 0 && !analysis.jsonLines && (
                                            <button
                                                type="button"
                                                className="underline underline-offset-2 hover:text-red-200"
                                                onClick={() => goToError(analysis.error.position)}
                                            >
                                                Go to error
                                            </button>
                                        )}
                                    </div>
                                )}
                                {analysis.kind === 'empty' && (
                                    <div className="flex-1 flex items-center justify-center p-3">
                                        <p className="rounded-lg border border-dashed border-white/15 p-5 text-xs text-white/50 text-center max-w-md">
                                            Paste JSON {otherPane}, open a file, or load a sample to see the grid here.
                                        </p>
                                    </div>
                                )}

                                <div
                                    className={`jg-scroll flex-1 overflow-y-auto overflow-x-hidden transition-opacity ${
                                        gridState ? '' : 'hidden'
                                    } ${isStale ? 'opacity-60' : ''}`}
                                >
                                    <div ref={outputRef} className="w-full max-w-full min-w-0" />
                                </div>
                            </div>

                            {/* Panel Footer: Path Bar & Stats */}
                            <div className="h-8 sm:h-9 border-t border-white/10 px-3 flex items-center justify-between gap-2 text-[11px] bg-white/[0.02] flex-shrink-0 overflow-x-auto">
                                {selectedPath ? (
                                    <>
                                        <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden mr-2">
                                            <span className="text-[10px] font-mono uppercase tracking-wider text-white/40 flex-shrink-0">
                                                Path:
                                            </span>
                                            <code className="jg-scroll overflow-x-auto whitespace-nowrap text-[11px] text-white/90 font-mono py-0.5">
                                                {pathText}
                                            </code>
                                        </div>
                                        <div className="flex items-center gap-1 flex-shrink-0">
                                            <div role="group" aria-label="Path format" className="flex overflow-hidden rounded border border-white/10">
                                                {(Object.keys(PATH_FORMAT_LABELS) as PathFormat[]).map((format) => (
                                                    <button
                                                        key={format}
                                                        type="button"
                                                        aria-pressed={pathFormat === format}
                                                        onClick={() => setPathFormat(format)}
                                                        className={`px-1.5 py-0.5 text-[10px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70 ${
                                                            pathFormat === format ? 'bg-white text-black' : 'bg-white/5 text-white/70 hover:text-white'
                                                        }`}
                                                    >
                                                        {PATH_FORMAT_LABELS[format]}
                                                    </button>
                                                ))}
                                            </div>
                                            <button type="button" className={buttonClass} onClick={copyPath}>
                                                Copy path
                                            </button>
                                            <button type="button" className={buttonClass} onClick={copyValue}>
                                                Copy value
                                            </button>
                                            {canExportSelection && (
                                                <button type="button" className={buttonClass} onClick={() => exportCsvAt(selectedPath)}>
                                                    Export CSV
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                aria-label="Clear selection"
                                                onClick={clearSelection}
                                                className="text-white/50 hover:text-white px-1.5 py-0.5 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <p className="text-[11px] text-white/40">
                                            Select any key or value to copy its path. Press / to search.
                                        </p>
                                        {gridState && (
                                            <p className="text-[11px] text-white/50 font-mono tabular-nums whitespace-nowrap flex-shrink-0">
                                                {formatBytes(gridState.bytes)}, {plural(gridState.stats.values, 'value')}, {plural(gridState.stats.maxDepth, 'level')} deep
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </main>
            </div>
            <AboutDialog />
        </div>
    );
}

export default JsonGridView;
