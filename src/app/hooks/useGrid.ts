import { useEffect, useMemo, useRef, useState } from 'react';
import { JsonPath, JsonValue, getAtPath } from '../../core';
import { JSONGrid } from '../../grid';
import { DocumentState } from '../model/document';

export interface GridSelection {
    path: JsonPath;
    value: JsonValue;
}

/** Keeps a JSONGrid in step with the document, and exposes what is selected in it. */
export function useGrid({ shown, revision }: DocumentState, onExportCsv: (path: JsonPath) => void) {
    const containerRef = useRef<HTMLDivElement>(null);
    const gridRef = useRef<JSONGrid | null>(null);
    const drawnRevision = useRef(revision);
    const [selectedPath, setSelectedPath] = useState<JsonPath | null>(null);

    const latestExport = useRef(onExportCsv);
    latestExport.current = onExportCsv;

    // Declared before the effect below so the grid exists when data first arrives.
    useEffect(() => {
        const grid = new JSONGrid(containerRef.current!, {
            onSelect: setSelectedPath,
            onExportCsv: (path) => latestExport.current(path),
        });
        gridRef.current = grid;
        return () => {
            grid.destroy();
            gridRef.current = null;
        };
    }, []);

    useEffect(() => {
        const isSameDocument = drawnRevision.current === revision;
        drawnRevision.current = revision;
        if (!isSameDocument) setSelectedPath(null);
        if (shown) gridRef.current?.setData(shown.value, { preserveState: isSameDocument });
        else gridRef.current?.clear();
    }, [shown, revision]);

    // Derived, so a selection whose path was edited away simply stops being one.
    const selection = useMemo<GridSelection | null>(() => {
        const value = shown && selectedPath ? getAtPath(shown.value, selectedPath) : undefined;
        return value === undefined ? null : { path: selectedPath!, value };
    }, [shown, selectedPath]);

    return { containerRef, gridRef, selection };
}
