import { useRef } from 'react';
import { ACCEPTED_FILES } from '../model/importers';
import { Icon } from './Icon';

/** Which panels are on screen. */
export type View = 'split' | 'input' | 'output';

const VIEWS = [
    { view: 'split', label: 'Split view', icon: 'split' },
    { view: 'input', label: 'Editor', icon: 'edit' },
    { view: 'output', label: 'Grid', icon: 'grid' },
] as const;

interface AppHeaderProps {
    backHref: string | null;
    backLabel: string;
    view: View;
    onViewChange: (view: View) => void;
    onOpenFile: (file: File) => void;
    onCopy: () => void;
    onDownload: () => void;
    onAbout: () => void;
}

export function AppHeader({ backHref, backLabel, view, onViewChange, onOpenFile, onCopy, onDownload, onAbout }: AppHeaderProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);

    return (
        <header className="app-header">
            <div className="header-start">
                {backHref && (
                    <a href={backHref} className="btn btn-xs" title={backLabel}>
                        <Icon name="back" size={13} />
                        <span className="header-label">{backLabel}</span>
                    </a>
                )}
                <h1 className="brand">
                    <svg className="brand-mark" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                        <path d="M7 3H5.5A2 2 0 0 0 3.5 5v3.5L2 11l1.5 2.5V17a2 2 0 0 0 2 2H7M15 3h1.5a2 2 0 0 1 2 2v3.5L20 11l-1.5 2.5V17a2 2 0 0 1-2 2H15" />
                        <path d="M9 11h4" className="brand-signal" />
                    </svg>
                    JSON Grid View
                </h1>
            </div>

            <div role="group" aria-label="View" className="view-switch">
                {VIEWS.map((option) => (
                    <button
                        key={option.view}
                        type="button"
                        className="view-btn"
                        data-view={option.view}
                        aria-pressed={view === option.view}
                        onClick={() => onViewChange(option.view)}
                    >
                        <Icon name={option.icon} size={16} />
                        {option.label}
                    </button>
                ))}
            </div>

            <div className="header-end">
                <input
                    ref={fileInputRef}
                    type="file"
                    hidden
                    accept={ACCEPTED_FILES}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onOpenFile(file);
                        e.target.value = ''; // so the same file can be opened again
                    }}
                />
                <button type="button" className="btn btn-ghost header-action" title="Open a file" onClick={() => fileInputRef.current?.click()}>
                    <Icon name="file" />
                    <span className="header-label">Open file</span>
                </button>
                <button type="button" className="btn btn-ghost header-action" title="Copy formatted JSON" onClick={onCopy}>
                    <Icon name="copy" />
                    <span className="header-label">Copy JSON</span>
                </button>
                <button type="button" className="btn header-action" title="Download formatted JSON" onClick={onDownload}>
                    <Icon name="download" />
                    <span className="header-label">Download</span>
                </button>
                <button type="button" className="btn btn-ghost btn-icon" aria-label="About this tool" aria-haspopup="dialog" title="About this tool" onClick={onAbout}>
                    <Icon name="info" size={16} />
                </button>
            </div>
        </header>
    );
}
