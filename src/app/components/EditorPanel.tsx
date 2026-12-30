import { KeyboardEvent, RefObject, useId } from 'react';
import { plural } from '../../core';
import { Analysis } from '../model/document';
import { SAMPLES } from '../model/samples';
import { ActionSelect } from './ActionSelect';

const SAMPLE_OPTIONS = SAMPLES.map(({ id, label }) => ({ value: id, label }));

const STATUS: Record<Analysis['kind'], string> = { ok: 'Valid JSON', error: 'Not valid JSON', empty: 'Empty' };

interface EditorPanelProps {
    editorRef: RefObject<HTMLTextAreaElement>;
    text: string;
    analysis: Analysis;
    onEdit: (text: string) => void;
    onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
    onLoadSample: (id: string) => void;
    onPrettify: () => void;
    onMinify: () => void;
    onClear: () => void;
    onConvert: () => void;
    onGoToError: () => void;
}

export function EditorPanel({
    editorRef, text, analysis, onEdit, onKeyDown, onLoadSample, onPrettify, onMinify, onClear, onConvert, onGoToError,
}: EditorPanelProps) {
    const id = useId();
    const feedbackId = `${id}-feedback`;
    const helpId = `${id}-help`;

    return (
        <section className="panel panel-input" aria-labelledby={`${id}-title`}>
            <div className="panel-header">
                <div className="panel-title-wrap">
                    <h2 className="panel-title" id={`${id}-title`}>Editor</h2>
                    <span className="panel-meta">{plural(text.length, 'character')}</span>
                </div>
                <div className="panel-actions">
                    <ActionSelect label="Load a sample" placeholder="Samples" options={SAMPLE_OPTIONS} onSelect={onLoadSample} />
                    <button type="button" className="btn btn-xs" onClick={onPrettify}>Prettify</button>
                    <button type="button" className="btn btn-xs" onClick={onMinify}>Minify</button>
                    <button type="button" className="btn btn-xs" onClick={onClear}>Clear</button>
                </div>
            </div>

            <div className="editor-body">
                <textarea
                    ref={editorRef}
                    className="field field-mono editor"
                    value={text}
                    onChange={(e) => onEdit(e.target.value)}
                    onKeyDown={onKeyDown}
                    aria-label="JSON input"
                    aria-describedby={`${feedbackId} ${helpId}`}
                    aria-invalid={analysis.kind === 'error'}
                    placeholder="Paste JSON, JSON-LD or a page's HTML source here, or drop a file"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                />
                <div id={feedbackId} className="editor-feedback" aria-live="polite">
                    {analysis.kind === 'error' && <Feedback analysis={analysis} onConvert={onConvert} onGoToError={onGoToError} />}
                </div>
            </div>

            <div className="panel-footer">
                <span className="status-badge" data-state={analysis.kind}>
                    <span className="status-badge-dot" aria-hidden="true" />
                    {STATUS[analysis.kind]}
                </span>
                <span id={helpId} className="footer-status">Tab indents. Press Esc, then Tab, to leave the editor.</span>
            </div>
        </section>
    );
}

interface FeedbackProps {
    analysis: Extract<Analysis, { kind: 'error' }>;
    onConvert: () => void;
    onGoToError: () => void;
}

/** What is wrong with the input, or what it could be converted from. */
function Feedback({ analysis: { error, suggestion }, onConvert, onGoToError }: FeedbackProps) {
    if (suggestion?.kind === 'json-ld') {
        return (
            <div className="message">
                <p>This looks like a page's HTML source with {plural(suggestion.count, 'JSON-LD block')}.</p>
                <button type="button" className="btn btn-xs btn-primary" onClick={onConvert}>Extract JSON-LD</button>
            </div>
        );
    }
    if (suggestion?.kind === 'json-lines') {
        return (
            <div className="message">
                <p>This looks like JSON Lines, with one record per line ({plural(suggestion.records.length, 'record')}).</p>
                <button type="button" className="btn btn-xs btn-primary" onClick={onConvert}>Convert to a list</button>
            </div>
        );
    }
    return (
        <div className="message is-poor">
            <div>
                <p>{error.reason}. Line {error.line}, column {error.column}.</p>
                {suggestion?.kind === 'html' && (
                    <p className="message-note">This looks like HTML, but it has no JSON-LD script blocks to extract.</p>
                )}
            </div>
            <button type="button" className="btn btn-xs" onClick={onGoToError}>Go to error</button>
        </div>
    );
}
