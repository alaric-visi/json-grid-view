import React, { useEffect, useRef } from 'react';

export function AboutDialog() {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        const handleBackdropClick = (e: MouseEvent) => {
            if (e.target === dialog) dialog.close();
        };

        dialog.addEventListener('click', handleBackdropClick);
        return () => dialog.removeEventListener('click', handleBackdropClick);
    }, []);

    return (
        <dialog
            ref={dialogRef}
            id="about-dialog"
            aria-labelledby="about-dialog-title"
            className="m-auto w-[min(680px,calc(100vw-2rem))] max-h-[85dvh] overflow-y-auto rounded-2xl border border-white/15 bg-neutral-950 p-0 text-white shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
        >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 sticky top-0 bg-neutral-950/95 backdrop-blur">
                <div>
                    <h2 id="about-dialog-title" className="text-base font-semibold tracking-tight text-white m-0">
                        About JSON Grid View
                    </h2>
                    <p className="text-xs text-white/50 m-0 mt-0.5">
                        100% client-side JSON, JSON Lines &amp; HTML JSON-LD explorer
                    </p>
                </div>
                <button
                    type="button"
                    id="btn-close-about"
                    onClick={() => dialogRef.current?.close()}
                    className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-white/80 hover:text-white transition-colors"
                >
                    Close
                </button>
            </div>

            <div className="px-6 py-5 space-y-5 text-sm text-white/75 leading-relaxed">
                <section className="space-y-1.5">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-white/50 m-0">Getting data in</h3>
                    <p className="m-0">
                        Paste, type, open a file, or drop a file directly onto the editor. Paste full HTML page source
                        to extract every <code className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">&lt;script type=&quot;application/ld+json&quot;&gt;</code> block
                        with exact line/column error reporting. JSON Lines (<code className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">.jsonl</code> / <code className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">.ndjson</code>)
                        files convert automatically into a structured list.
                    </p>
                </section>

                <section className="space-y-1.5">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-white/50 m-0">Editing &amp; precision</h3>
                    <p className="m-0">
                        Prettify, Minify, Copy and Clear all support undo (<kbd className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">Ctrl+Z</kbd> / <kbd className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">⌘Z</kbd>).
                        Large integers above 2^53 are preserved losslessly without floating-point rounding.
                    </p>
                </section>

                <section className="space-y-1.5">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-white/50 m-0">Reading, searching &amp; exporting</h3>
                    <p className="m-0">
                        Press <kbd className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">/</kbd> anywhere to jump to search,
                        and <kbd className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">Enter</kbd> / <kbd className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">Shift+Enter</kbd> to step through matches.
                        Click any key or value to copy its JavaScript, JSONPath or <code className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">jq</code> path, or export any array of objects as a formula-safe CSV.
                    </p>
                </section>

                <section className="space-y-1.5 border-t border-white/10 pt-4 text-xs text-white/55">
                    <p className="m-0">
                        All parsing, rendering and CSV generation happen locally in your browser — nothing is uploaded or sent to any server.
                        Files up to 50 MB are supported; syntax highlighting turns off above 200 KB to keep editing fast.
                    </p>
                </section>
            </div>
        </dialog>
    );
}
