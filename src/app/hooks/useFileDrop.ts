import { DragEvent, useState } from 'react';

/** Accepts a file dropped anywhere on an element. */
export function useFileDrop(onFile: (file: File) => void) {
    const [isDragging, setIsDragging] = useState(false);

    const dropProps = {
        onDragOver: (e: DragEvent) => {
            if (!e.dataTransfer.types.includes('Files')) return;
            e.preventDefault();
            setIsDragging(true);
        },
        onDragLeave: (e: DragEvent) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
        },
        onDrop: (e: DragEvent) => {
            if (!e.dataTransfer.types.includes('Files')) return;
            e.preventDefault(); // a missed drop would navigate away from the page
            setIsDragging(false);
            const file = e.dataTransfer.files[0];
            if (file) onFile(file);
        },
    };

    return { isDragging, dropProps };
}
