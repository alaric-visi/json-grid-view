import { useCallback, useEffect, useRef, useState } from 'react';

export interface ToastMessage {
    text: string;
    tone: 'success' | 'error';
}

const DURATION = { success: 2500, error: 6000 };

export function useToast() {
    const [toast, setToast] = useState<ToastMessage | null>(null);
    const timer = useRef<number>();

    useEffect(() => () => window.clearTimeout(timer.current), []);

    const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
        window.clearTimeout(timer.current);
        setToast({ text, tone });
        timer.current = window.setTimeout(() => setToast(null), DURATION[tone]);
    }, []);
    const dismissToast = useCallback(() => setToast(null), []);

    return { toast, showToast, dismissToast };
}
