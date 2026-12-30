import { useEffect } from 'react';
import { writeStored } from '../browser';

/** Remembers a value between visits. Pass null to forget it. */
export function useStoredValue(storageKey: string | null, name: string, value: string | null): void {
    useEffect(() => writeStored(storageKey, name, value), [storageKey, name, value]);
}
