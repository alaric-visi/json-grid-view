import { RefObject, useId } from 'react';
import { formatBytes, plural } from '../../core';
import { GridSearch } from '../hooks/useGridSearch';
import { DocumentState, isStale } from '../model/document';
import { ActionSelect } from './ActionSelect';
import { EmptyState } from './EmptyState';
import { PathBar, PathBarProps } from './PathBar';
import { SearchBar } from './SearchBar';

const LEVEL_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: plural(n, 'level') }));

interface GridPanelProps {
    doc: DocumentState;
    containerRef: RefObject<HTMLDivElement>;
    search: GridSearch;
    searchInputRef: RefObject<HTMLInputElement>;
    pathBar: PathBarProps;
    onExpandAll: () => void;
    onCollapseAll: () => void;
    onOpenLevels: (levels: number) => void;
    onLoadSample: (id: string) => void;
    onShowError: () => void;
}

export function GridPanel({
    doc, containerRef, search, searchInputRef, pathBar, onExpandAll, onCollapseAll, onOpenLevels, onLoadSample, onShowError,
}: GridPanelProps) {
    const id = useId();
    const { shown, analysis } = doc;

    return (
        <section className="panel panel-output" aria-labelledby={`${id}-title`}>
            <div className="panel-header">
                <div className="panel-title-wrap">
                    <h2 className="panel-title" id={`${id}-title`}>Grid</h2>
                    {shown && (
                        <span className="panel-meta">
                            {formatBytes(shown.bytes)}, {plural(shown.stats.values, 'value')}, {plural(shown.stats.maxDepth, 'level')} deep
                        </span>
                    )}
                </div>
                <div className="panel-actions">
                    <button type="button" className="btn btn-xs" disabled={!shown} onClick={onExpandAll}>Expand all</button>
                    <button type="button" className="btn btn-xs" disabled={!shown} onClick={onCollapseAll}>Collapse all</button>
                    <ActionSelect
                        label="Open a number of levels"
                        placeholder="Open levels"
                        options={LEVEL_OPTIONS}
                        disabled={!shown}
                        onSelect={(levels) => onOpenLevels(Number(levels))}
                    />
                </div>
            </div>

            {/* Hidden rather than removed: the grid and its search outlive a cleared document. */}
            <div className="grid-toolbar" hidden={!shown}>
                <SearchBar search={search} inputRef={searchInputRef} />
            </div>

            <div className="output-body">
                {isStale(doc) && (
                    <p className="message is-warning">Showing the last valid version. Fix the error in the editor to update the grid.</p>
                )}
                {analysis.kind === 'empty' && <EmptyState onLoadSample={onLoadSample} />}
                {analysis.kind === 'error' && !shown && (
                    <div className="message is-poor">
                        <p>
                            {analysis.suggestion && analysis.suggestion.kind !== 'html'
                                ? "This isn't JSON yet, but it can be converted from the editor."
                                : `The input isn't valid JSON: ${analysis.error.reason}.`}
                        </p>
                        <button type="button" className="btn btn-xs" onClick={onShowError}>Show in editor</button>
                    </div>
                )}
                <div className={`card grid-card${isStale(doc) ? ' is-stale' : ''}`} hidden={!shown}>
                    <div ref={containerRef} />
                </div>
            </div>

            <div className="panel-footer">
                <PathBar {...pathBar} />
            </div>
        </section>
    );
}
