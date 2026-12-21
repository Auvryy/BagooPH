import React, { useImperativeHandle, useRef } from 'react';
import BagooLogo from '@/Components/BagooLogo';

export interface IntroWipeHandle {
    /** Called imperatively from requestAnimationFrame (zero React re-renders per frame!) */
    setWipe: (frontPct: number, rearPct: number, showEdge: boolean) => void;
    setLogoOpacity: (opacity: number, scale: number) => void;
    setBackdropOpacity: (opacity: number) => void;
}

interface IntroTruckTransitionProps {
    phase: 'loading' | 'morph' | 'wipe' | 'settled';
    progress: number;
    onSkip: () => void;
}

const IntroTruckTransition = React.forwardRef<IntroWipeHandle, IntroTruckTransitionProps>(
    ({ phase, progress, onSkip }, ref) => {
        const curtainRef = useRef<HTMLDivElement | null>(null);
        const flutedEdgeRef = useRef<HTMLDivElement | null>(null);
        const logoWrapRef = useRef<HTMLDivElement | null>(null);

        useImperativeHandle(ref, () => ({
            setWipe(frontPct: number, rearPct: number, showEdge: boolean) {
                const clampedFront = Math.max(0, Math.min(115, frontPct));
                const clampedRear = Math.max(0, Math.min(118, rearPct));
                if (curtainRef.current) {
                    curtainRef.current.style.clipPath = `inset(0 0 0 ${clampedFront}%)`;
                }
                if (flutedEdgeRef.current) {
                    flutedEdgeRef.current.style.opacity = showEdge ? '1' : '0';
                    flutedEdgeRef.current.style.transform = `translate3d(${clampedRear}vw, 0, 0) translateX(-100%)`;
                }
            },
            setLogoOpacity(opacity: number, scale: number) {
                if (logoWrapRef.current) {
                    logoWrapRef.current.style.opacity = String(Math.max(0, Math.min(1, opacity)));
                    logoWrapRef.current.style.transform = `scale(${scale})`;
                }
            },
            setBackdropOpacity(opacity: number) {
                if (curtainRef.current) {
                    curtainRef.current.style.opacity = String(Math.max(0, Math.min(1, opacity)));
                }
            },
        }));

        if (phase === 'settled') {
            return null;
        }

        const clampedProgress = Math.max(0.06, Math.min(1, progress));

        return (
            <div
                aria-hidden={phase === 'wipe'}
                className="fixed inset-0 z-50 pointer-events-none select-none overflow-hidden"
            >
                {/* Pure studio white curtain clipped cleanly behind the passing 3D truck */}
                <div
                    ref={curtainRef}
                    className="absolute inset-0 bg-white"
                    style={{
                        clipPath: 'inset(0 0 0 0%)',
                        willChange: 'clip-path, opacity',
                    }}
                >
                    {/* Beat 0: Minimal centered preloader emblem that morphs smoothly into the truck side panel */}
                    <div
                        ref={logoWrapRef}
                        className="absolute inset-0 flex flex-col items-center justify-center"
                        style={{
                            transition: phase === 'loading' ? 'none' : 'opacity 0.25s ease',
                        }}
                    >
                        <BagooLogo className="h-[88px] w-[88px] sm:h-[104px] sm:w-[104px]" rounded="rounded-[22px]" />
                        <p className="mt-4 text-[13px] font-bold tracking-[0.22em] uppercase text-[#0F172A]">
                            Bagoo<span className="text-[#E00D42]">PH</span>
                        </p>
                        <div className="mt-4 h-[2px] w-28 overflow-hidden rounded-full bg-[#0F172A]/10">
                            <div
                                className="seller-intro-bar-fill h-full w-full rounded-full bg-[#E00D42]"
                                style={{ transform: `scaleX(${clampedProgress})` }}
                            />
                        </div>
                    </div>
                </div>

                {/* Vertical Fluted Refractive Glass Ribbon riding in lockstep behind the truck */}
                <div
                    ref={flutedEdgeRef}
                    className="fluted-wipe-edge fixed inset-y-0 left-0 opacity-0 pointer-events-none"
                    style={{
                        transform: 'translate3d(0vw, 0, 0) translateX(-100%)',
                        willChange: 'transform, opacity',
                    }}
                />

                {/* Quiet Skip button during intro */}
                <button
                    type="button"
                    onClick={onSkip}
                    className="pointer-events-auto fixed bottom-6 right-6 rounded-full bg-white/80 px-4 py-1.5 text-[12px] font-semibold text-[#334155] border border-[#0F172A]/10 shadow-sm backdrop-blur-md transition hover:bg-white hover:text-[#0F172A]"
                >
                    Skip intro
                </button>
            </div>
        );
    }
);

IntroTruckTransition.displayName = 'IntroTruckTransition';

export default IntroTruckTransition;
