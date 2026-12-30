/** Small helpers for building elements. Text is always set as text, never as HTML. */

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

export function button(className: string, label?: string): HTMLButtonElement {
    const node = el('button', className, label);
    node.type = 'button';
    return node;
}

export function externalLink(text: string, href: string, title: string, className: string): HTMLAnchorElement {
    const a = el('a', className, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = title;
    return a;
}
