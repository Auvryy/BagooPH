import { useEffect, useRef } from 'react';

interface BarcodeWedgeOptions {
    onScan: (barcode: string) => void;
    enabled?: boolean;
    maxKeyIntervalMs?: number;
    minBarcodeLength?: number;
    primaryInputId?: string;
}

/**
 * Global Keyboard Wedge Listener for Industrial Handheld Barcode Guns
 * Captures rapid laser scanner bursts without hijacking secondary form inputs.
 */
export function useBarcodeWedge({
    onScan,
    enabled = true,
    maxKeyIntervalMs = 50,
    minBarcodeLength = 3,
    primaryInputId = 'barcode-field',
}: BarcodeWedgeOptions) {
    const bufferRef = useRef<string>('');
    const lastKeyTimeRef = useRef<number>(0);
    const onScanRef = useRef(onScan);
    onScanRef.current = onScan;

    useEffect(() => {
        if (!enabled || typeof window === 'undefined') return;

        const handleKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            const isEditableField =
                target?.tagName === 'TEXTAREA' ||
                target?.tagName === 'SELECT' ||
                Boolean(target?.isContentEditable) ||
                (target?.tagName === 'INPUT' && target.id !== primaryInputId);

            if (isEditableField) {
                bufferRef.current = '';
                return;
            }

            const now = Date.now();
            const timeSinceLastKey = now - lastKeyTimeRef.current;
            lastKeyTimeRef.current = now;

            if (event.key === 'Enter') {
                const buffer = bufferRef.current.trim();
                if (buffer.length >= minBarcodeLength) {
                    // Successfully decoded barcode burst from scanner gun
                    event.preventDefault();
                    event.stopPropagation();
                    onScanRef.current(buffer);
                }
                bufferRef.current = '';
                return;
            }

            // Printable single-character keys only
            if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
                if (timeSinceLastKey > maxKeyIntervalMs && bufferRef.current.length > 0) {
                    // Interval too slow for scanner gun; likely human typing, reset buffer
                    bufferRef.current = '';
                }

                bufferRef.current += event.key;
            }
        };

        window.addEventListener('keydown', handleKeyDown, true);
        return () => {
            window.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [enabled, maxKeyIntervalMs, minBarcodeLength, primaryInputId]);
}
