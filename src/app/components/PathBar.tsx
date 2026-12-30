import { PATH_FORMATS, PathFormat, formatPath, isPlainObject, pathFormatLabel } from '../../core';
import { GridSelection } from '../hooks/useGrid';
import { Icon } from './Icon';
import { Segmented } from './Segmented';

const FORMAT_OPTIONS = PATH_FORMATS.map((format) => ({ value: format, label: pathFormatLabel(format) }));

export interface PathBarProps {
    selection: GridSelection | null;
    format: PathFormat;
    onFormatChange: (format: PathFormat) => void;
    onCopyPath: () => void;
    onCopyValue: () => void;
    onExportCsv: () => void;
    onClear: () => void;
}

export function PathBar({ selection, format, onFormatChange, onCopyPath, onCopyValue, onExportCsv, onClear }: PathBarProps) {
    if (!selection) {
        return <span className="footer-status">Select any key or value to copy its path. Press / to search.</span>;
    }
    const canExport = Array.isArray(selection.value) && selection.value.some(isPlainObject);

    return (
        <div className="path-bar">
            <code className="path-text" tabIndex={0} aria-label="Selected path">{formatPath(selection.path, format)}</code>
            <div className="path-actions">
                <Segmented label="Path format" options={FORMAT_OPTIONS} value={format} onChange={onFormatChange} />
                <button type="button" className="btn btn-xs" onClick={onCopyPath}>Copy path</button>
                <button type="button" className="btn btn-xs" onClick={onCopyValue}>Copy value</button>
                {canExport && <button type="button" className="btn btn-xs" onClick={onExportCsv}>Export CSV</button>}
                <button type="button" className="icon-button" aria-label="Clear selection" onClick={onClear}>
                    <Icon name="close" />
                </button>
            </div>
        </div>
    );
}
