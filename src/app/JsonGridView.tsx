import { CSSProperties, useCallback, useRef, useState } from 'react';
import { JsonPath, JsonValue, PathFormat, formatPath, getAtPath, isPathFormat, parseJson, plural, stringifyJson, toCsv, toParseError } from '../core';
import { copyText, downloadText, readStored } from './browser';
import { AboutDialog } from './components/AboutDialog';
import { AppHeader, View } from './components/AppHeader';
import { EditorPanel } from './components/EditorPanel';
import { GridPanel } from './components/GridPanel';
import { Notice } from './components/Notice';
import { useDocument } from './hooks/useDocument';
import { useEditor } from './hooks/useEditor';
import { useFileDrop } from './hooks/useFileDrop';
import { useGrid } from './hooks/useGrid';
import { useGridSearch } from './hooks/useGridSearch';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useSearchShortcut } from './hooks/useSearchShortcut';
import { MAX_SPLIT, MIN_SPLIT, useSplit } from './hooks/useSplit';
import { useStoredValue } from './hooks/useStoredValue';
import { useToast } from './hooks/useToast';
import { ImportResult, NoticeLine, importFile, importJsonLd, importJsonLines, normaliseLineBreaks } from './model/importers';
import { SAMPLES } from './model/samples';

export interface JsonGridViewProps {
    /** Link shown beside the title. Pass null to hide it. */
    backHref?: string | null;
    backLabel?: string;
    /** Prefix for remembering the last input in localStorage. Pass null to turn it off. */
    storageKey?: string | null;
}

function storedPathFormat(storageKey: string | null): PathFormat {
    const stored = readStored(storageKey, 'pathFormat');
    return isPathFormat(stored) ? stored : 'js';
}

/** A file name from the nearest named key, e.g. ["data", "rows", 3] gives "rows". */
function fileNameFor(path: JsonPath): string {
    const key = path.findLast((segment) => typeof segment === 'string') ?? '';
    return String(key).replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'data';
}

export function JsonGridView({ backHref = null, backLabel = 'Back to Tools', storageKey = 'json-grid-view' }: JsonGridViewProps) {
    const { doc, edit, load, reformat } = useDocument(storageKey);
    const { toast, showToast, dismissToast } = useToast();
    const [notice, setNotice] = useState<NoticeLine[] | null>(null);
    const [isAboutOpen, setIsAboutOpen] = useState(false);
    const [pathFormat, setPathFormat] = useState(() => storedPathFormat(storageKey));
    useStoredValue(storageKey, 'pathFormat', pathFormat);

    // -- Views ----------------------------------------------------------------

    const [chosenView, setView] = useState<View>('split');
    const isNarrow = useMediaQuery('(max-width: 900px)');
    const view = isNarrow && chosenView === 'split' ? 'output' : chosenView; // no room for both
    const split = useSplit(storageKey);

    /** Brings a panel on screen, then runs an action that needs it to be visible. */
    const showPanel = (panel: 'input' | 'output', then: () => void) => {
        if (view !== 'split' && view !== panel) setView(isNarrow ? panel : 'split');
        requestAnimationFrame(then);
    };

    // -- Grid -----------------------------------------------------------------

    const exportCsv = (path: JsonPath) => {
        const list = doc.shown && getAtPath(doc.shown.value, path);
        if (!Array.isArray(list)) return;
        const fileName = `${fileNameFor(path)}.csv`;
        downloadText(toCsv(list), fileName, 'text/csv;charset=utf-8');
        showToast(`Exported ${plural(list.length, 'row')} to ${fileName}`);
    };

    const { containerRef, gridRef, selection } = useGrid(doc, exportCsv);
    const search = useGridSearch(gridRef, doc);
    const searchInputRef = useRef<HTMLInputElement>(null);
    useSearchShortcut(() => {
        if (doc.shown) showPanel('output', () => searchInputRef.current?.focus());
    });

    const openLevels = (levels: number) => {
        const result = gridRef.current?.expandToDepth(levels);
        if (result?.truncated) showToast('Opened as much as fits. Use search to jump to anything still closed.');
    };

    // -- Documents ------------------------------------------------------------

    const editor = useEditor(edit);
    const { replaceText } = editor;

    const loadText = useCallback((rawText: string) => {
        const text = normaliseLineBreaks(rawText);
        replaceText(text);
        load(text);
    }, [load, replaceText]);

    const applyImport = useCallback((result: ImportResult) => {
        if (!result.ok) {
            showToast(result.reason, 'error');
            return;
        }
        setNotice(result.notice ?? null);
        if (result.text !== null) loadText(result.text);
        if (result.message) showToast(result.message);
    }, [loadText, showToast]);

    const openFile = async (file: File) => applyImport(await importFile(file));
    const { isDragging, dropProps } = useFileDrop(openFile);

    const loadSample = (id: string) => {
        const sample = SAMPLES.find((s) => s.id === id);
        if (!sample) return;
        applyImport(id === 'html'
            ? importJsonLd(sample.text, 'sample HTML')
            : { ok: true, text: sample.text, message: `Loaded sample: ${sample.label}` });
    };

    const convertInput = () => {
        const suggestion = doc.analysis.kind === 'error' ? doc.analysis.suggestion : null;
        if (suggestion?.kind === 'json-ld') applyImport(importJsonLd(doc.text));
        if (suggestion?.kind === 'json-lines') applyImport(importJsonLines(suggestion.records));
    };

    const goToError = () => {
        const { analysis } = doc;
        if (analysis.kind === 'error') showPanel('input', () => editor.goTo(analysis.error.position));
    };

    const clearInput = () => {
        if (doc.text) applyImport({ ok: true, text: '', message: 'Cleared' });
    };

    // -- Output ---------------------------------------------------------------

    /** Runs an action on the parsed input, or says why it can't. */
    const withValidInput = (action: string, run: (value: JsonValue) => void) => {
        let value: JsonValue;
        try {
            value = parseJson(doc.text);
        } catch (e) {
            const { reason, line, column } = toParseError(e, doc.text);
            showToast(`${action} needs valid JSON. ${reason} (line ${line}, column ${column}).`, 'error');
            return;
        }
        run(value);
    };

    const layOut = (action: string, indent: number, done: string) => withValidInput(action, (value) => {
        const text = stringifyJson(value, indent);
        replaceText(text);
        reformat(text);
        showToast(done);
    });

    const copy = async (text: string, done: string) => {
        if (await copyText(text)) showToast(done);
        else showToast('Copying failed. The browser blocked clipboard access.', 'error');
    };

    return (
        <div className="app-container" {...dropProps}>
            <AppHeader
                backHref={backHref}
                backLabel={backLabel}
                view={view}
                onViewChange={setView}
                onOpenFile={openFile}
                onCopy={() => withValidInput('Copy', (value) => void copy(stringifyJson(value), 'Copied formatted JSON'))}
                onDownload={() => withValidInput('Download', (value) => {
                    downloadText(stringifyJson(value), 'data.json', 'application/json');
                    showToast('Downloaded data.json');
                })}
                onAbout={() => setIsAboutOpen(true)}
            />

            {notice && <Notice lines={notice} onDismiss={() => setNotice(null)} />}

            <main
                ref={split.workspaceRef}
                className="workspace"
                data-view={view}
                style={{ '--split': `${split.percent}%` } as CSSProperties}
            >
                <EditorPanel
                    editorRef={editor.ref}
                    text={doc.text}
                    analysis={doc.analysis}
                    onEdit={edit}
                    onKeyDown={editor.onKeyDown}
                    onLoadSample={loadSample}
                    onPrettify={() => layOut('Prettify', 2, 'Prettified')}
                    onMinify={() => layOut('Minify', 0, 'Minified')}
                    onClear={clearInput}
                    onConvert={convertInput}
                    onGoToError={goToError}
                />

                <div
                    className={`split-resizer${split.isResizing ? ' is-resizing' : ''}`}
                    role="separator"
                    tabIndex={0}
                    aria-orientation="vertical"
                    aria-label="Resize panels"
                    aria-valuemin={MIN_SPLIT}
                    aria-valuemax={MAX_SPLIT}
                    aria-valuenow={Math.round(split.percent)}
                    title="Drag, or use the arrow keys, to resize the panels. Double-click to reset."
                    {...split.dividerProps}
                >
                    <div className="split-resizer-line" />
                    <div className="split-resizer-handle" />
                </div>

                <GridPanel
                    doc={doc}
                    containerRef={containerRef}
                    search={search}
                    searchInputRef={searchInputRef}
                    onExpandAll={() => openLevels(Infinity)}
                    onCollapseAll={() => gridRef.current?.collapseAll()}
                    onOpenLevels={openLevels}
                    onLoadSample={loadSample}
                    onShowError={goToError}
                    pathBar={{
                        selection,
                        format: pathFormat,
                        onFormatChange: setPathFormat,
                        onCopyPath: () => selection && copy(formatPath(selection.path, pathFormat), 'Copied path'),
                        onCopyValue: () => selection && copy(
                            typeof selection.value === 'string' ? selection.value : stringifyJson(selection.value),
                            'Copied value',
                        ),
                        onExportCsv: () => selection && exportCsv(selection.path),
                        onClear: () => gridRef.current?.select(null),
                    }}
                />
            </main>

            {isDragging && <div className="drop-overlay">Drop to open the file</div>}
            <div className="toast-container" role="status" aria-live="polite">
                {toast && <div className={`toast toast-${toast.tone}`} onClick={dismissToast}>{toast.text}</div>}
            </div>
            <AboutDialog open={isAboutOpen} onClose={() => setIsAboutOpen(false)} />
        </div>
    );
}
