import React, { useEffect, useState } from 'react';
import BagooLogo from '@/Components/BagooLogo';
import LiquidGlassCanvas from './LiquidGlassCanvas';

interface SellerLandingLoaderProps {
    onRevealStart: () => void;
    onComplete: () => void;
    preloadSrc: string;
}

/**
 * Full-viewport liquid-glass loader that flushes cleanly downward from top to
 * bottom once fonts and the dashboard preview are ready.
 * Immediately skipped under prefers-reduced-motion.
 */
export default function SellerLandingLoader({
    onRevealStart,
    onComplete,
    preloadSrc,
}: SellerLandingLoaderProps) {
    const [progress, setProgress] = useState(14);
    const [flushing, setFlushing] = useState(false);
    const [done, setDone] = useState(false);

    useEffect(() => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) {
            onRevealStart();
            onComplete();
            setDone(true);
            return;
        }

        const prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';

        let cancelled = false;
        let ready = false;
        let minElapsed = false;
        let flushStarted = false;

        const progressTimer = window.setInterval(() => {
            setProgress((prev) => {
                if (flushStarted) return 100;
                if (prev >= 88) return prev;
                return Math.min(88, prev + (ready ? 16 : 8));
            });
        }, 65);

        const beginFlush = () => {
            if (cancelled || flushStarted) return;
            flushStarted = true;
            setProgress(100);
            window.clearInterval(progressTimer);
            window.setTimeout(() => {
                if (cancelled) return;
                setFlushing(true);
                onRevealStart();
                window.setTimeout(() => {
                    if (cancelled) return;
                    document.documentElement.style.overflow = prevOverflow;
                    setDone(true);
                    onComplete();
                }, 800);
            }, 90);
        };

        const checkReady = () => {
            if (ready && minElapsed) beginFlush();
        };

        const minTimer = window.setTimeout(() => {
            minElapsed = true;
            checkReady();
        }, 520);

        // Hard safety ceiling so the loader never stalls on slow connections.
        const maxTimer = window.setTimeout(() => {
            ready = true;
            minElapsed = true;
            beginFlush();
        }, 1250);

        const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
        const imgReady = new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = preloadSrc;
            if (img.complete) resolve();
        });

        Promise.all([fontsReady, imgReady]).then(() => {
            ready = true;
            checkReady();
        });

        return () => {
            cancelled = true;
            window.clearInterval(progressTimer);
            window.clearTimeout(minTimer);
            window.clearTimeout(maxTimer);
            document.documentElement.style.overflow = prevOverflow;
        };
    }, [onRevealStart, onComplete, preloadSrc]);

    if (done) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            aria-label="Loading BagooPH"
            className={`seller-loader-curtain fixed inset-0 z-50 overflow-hidden bg-[#0D101B] ${
                flushing ? 'seller-loader-flushing pointer-events-none' : ''
            }`}
        >
            <div className="absolute inset-0">
                <LiquidGlassCanvas mode="full" speed={0.95} active={!done} />
            </div>

            <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-6">
                <div
                    className={`flex flex-col items-center transition-[opacity,transform] duration-300 ease-out ${
                        flushing ? 'translate-y-4 opacity-0' : 'translate-y-0 opacity-100'
                    }`}
                >
                    <div className="flex items-center gap-3">
                        <BagooLogo className="h-9 w-9" rounded="rounded-[10px]" />
                        <span className="text-[22px] font-bold tracking-[-0.03em] text-white">
                            BagooPH
                        </span>
                    </div>

                    <div className="mt-6 h-[2px] w-36 overflow-hidden rounded-full bg-white/25">
                        <div
                            className="h-full rounded-full bg-white transition-[width] duration-150 ease-out"
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
