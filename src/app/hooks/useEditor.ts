import { KeyboardEvent, useCallback, useRef } from 'react';
import { insertText } from '../browser';

/** Larger replacements skip the browser's undo history, which gets slow on long text. */
const UNDOABLE_LIMIT = 200_000;
const INDENT = '  ';

/** Keyboard behaviour and imperative actions for the editor's textarea. */
export function useEditor(onEdit: (text: string) => void) {
    const ref = useRef<HTMLTextAreaElement>(null);
    const escapePressed = useRef(false);

    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        const isPlainTab = e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey;
        if (isPlainTab && !escapePressed.current) {
            e.preventDefault();
            const editor = e.currentTarget;
            const { selectionStart, selectionEnd, value } = editor;
            if (!insertText(INDENT)) {
                onEdit(value.slice(0, selectionStart) + INDENT + value.slice(selectionEnd));
                const caret = selectionStart + INDENT.length;
                requestAnimationFrame(() => editor.setSelectionRange(caret, caret));
            }
        }
        escapePressed.current = e.key === 'Escape';
    };

    /**
     * Swaps the whole text as one undoable step. When that isn't possible (long text, or the
     * editor is hidden) nothing happens here, and the new value arrives through React instead.
     */
    const replaceText = useCallback((text: string) => {
        const editor = ref.current;
        if (!editor) return;
        const isUndoable = Math.max(text.length, editor.value.length) <= UNDOABLE_LIMIT;
        if (isUndoable && text !== editor.value) {
            const previous = document.activeElement as HTMLElement | null;
            editor.focus({ preventScroll: true });
            if (document.activeElement === editor) {
                editor.select();
                insertText(text);
                editor.setSelectionRange(0, 0);
                previous?.focus({ preventScroll: true });
            }
        }
        editor.scrollTop = 0;
    }, []);

    const goTo = useCallback((position: number) => {
        const editor = ref.current;
        if (!editor) return;
        const start = Math.min(position, editor.value.length);
        const line = editor.value.slice(0, start).split('\n').length;
        const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 20;
        editor.scrollTop = Math.max(0, (line - 1) * lineHeight - editor.clientHeight / 3);
        editor.focus();
        editor.setSelectionRange(start, Math.min(start + 1, editor.value.length));
    }, []);

    return { ref, onKeyDown, replaceText, goTo };
}
