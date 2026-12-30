/** Thin wrappers over browser features that can be blocked or missing. */

export function readStored(storageKey: string | null, name: string): string | null {
    if (!storageKey) return null;
    try {
        return window.localStorage.getItem(`${storageKey}:${name}`);
    } catch {
        return null;
    }
}

export function writeStored(storageKey: string | null, name: string, value: string | null): void {
    if (!storageKey) return;
    try {
        if (value === null) window.localStorage.removeItem(`${storageKey}:${name}`);
        else window.localStorage.setItem(`${storageKey}:${name}`, value);
    } catch {
        // Storage can be full or blocked (private browsing). Nothing else depends on it.
    }
}

function runCommand(command: string, value?: string): boolean {
    try {
        return document.execCommand(command, false, value);
    } catch {
        return false;
    }
}

/** Types into the focused field through the browser, which keeps Undo working. */
export function insertText(text: string): boolean {
    return text ? runCommand('insertText', text) : runCommand('delete');
}

/** For pages the clipboard API refuses, e.g. those not served over HTTPS. */
function copyWithSelection(text: string): boolean {
    const previous = document.activeElement as HTMLElement | null;
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.readOnly = true;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    const ok = runCommand('copy');
    helper.remove();
    previous?.focus();
    return ok;
}

export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return copyWithSelection(text);
    }
}

export function downloadText(text: string, filename: string, type: string): void {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
