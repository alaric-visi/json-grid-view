import { ReactNode, useEffect, useRef } from 'react';
import { Icon } from './Icon';

const DETAILS: [string, ReactNode][] = [
    ['Inputs', <>JSON, JSON-LD, JSON Lines (<code>.jsonl</code>, <code>.ndjson</code>) or full HTML page source, pasted, opened or dropped. Files up to 50 MB</>],
    ['Page source', <>Every <code>&lt;script type="application/ld+json"&gt;</code> block is extracted, and broken blocks are reported with their line and column in the page</>],
    ['Precision', 'Integers above 2^53 and long decimals are kept exactly as written, in the grid and in everything you copy or export'],
    ['Editing', <>Prettify, Minify and Clear can be undone with <kbd>Ctrl Z</kbd> or <kbd>⌘ Z</kbd> on text up to 200,000 characters</>],
    ['Search', <>Press <kbd>/</kbd> to search, then <kbd>Enter</kbd> or <kbd>Shift Enter</kbd> to step through the matches</>],
    ['Paths', 'Select a key or value to copy its path as JavaScript, JSONPath or jq'],
    ['Exports', 'Formatted JSON, or any list of objects as CSV with spreadsheet formulas neutralised'],
    ['Your data', 'Everything runs in your browser and nothing is uploaded. Your last input, up to 2,000,000 characters, is kept in this browser only'],
];

export function AboutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        if (open) ref.current?.showModal();
    }, [open]);

    return (
        <dialog
            ref={ref}
            className="app-dialog"
            aria-labelledby="about-title"
            onClose={onClose}
            onClick={(e) => {
                if (e.target === e.currentTarget) e.currentTarget.close(); // the backdrop
            }}
        >
            <div className="dialog-header">
                <h2 className="dialog-title" id="about-title"><Icon name="info" size={16} /> About JSON Grid View</h2>
                <button type="button" className="icon-button" aria-label="Close" onClick={() => ref.current?.close()}>
                    <Icon name="close" />
                </button>
            </div>
            <div className="dialog-body">
                <p className="about-lead">JSON Grid View turns raw JSON into tables and cards you can sort, search and export.</p>
                <table className="about-table">
                    <tbody>
                        {DETAILS.map(([name, detail]) => (
                            <tr key={name}><th scope="row">{name}</th><td>{detail}</td></tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </dialog>
    );
}
