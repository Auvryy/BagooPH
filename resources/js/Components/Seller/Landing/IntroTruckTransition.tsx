import React from 'react';
import BagooLogo from '@/Components/BagooLogo';
import type { IntroPhase } from '@/Components/Seller/Landing/SellerCinemaStage';

interface IntroTruckTransitionProps {
    loadProgress: number;
    phase: IntroPhase;
    onSkip: () => void;
}

/**
 * Beat 0 (Desktop - 1) pure-white BagooPH vector logo preloader.
 * Immediately hands off seamlessly to the WebGL macro truck emblem once morph begins (zero ghostly double logo).
 */
export default function IntroTruckTransition({
    loadProgress,
    phase,
    onSkip,
}: IntroTruckTransitionProps) {
    if (phase === 'settled') return null;

    const barScale = Math.max(0.08, Math.min(1, loadProgress));

    return (
        <div className="fixed inset-0 z-50 pointer-events-none select-none overflow-hidden">
            {phase === 'loading' && (
                <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-white flex flex-col items-center justify-center"
                >
                    <div className="flex flex-col items-center gap-6">
                        <BagooLogo className="h-[84px] w-[84px]" rounded="rounded-[16px]" />
                        <div className="h-[2px] w-24 overflow-hidden rounded-full bg-[#14171F]/10">
                            <div
                                className="h-full w-full origin-left bg-[#E00D42] transition-transform duration-200 ease-out"
                                style={{ transform: `scaleX(${barScale})` }}
                            />
                        </div>
                    </div>
                </div>
            )}

            <button
                type="button"
                onClick={onSkip}
                className="pointer-events-auto fixed bottom-6 right-7 text-[12px] font-medium tracking-[0.02em] text-[#525B6B] hover:text-[#14171F] transition-colors"
            >
                Skip intro
            </button>
        </div>
    );
}
