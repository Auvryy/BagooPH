import React from 'react';
import BagooLogo from '@/Components/BagooLogo';
import { getDomainUrl } from '@/utils/domain';
import LiquidGlassCanvas from './LiquidGlassCanvas';

interface WaterGlassFooterSectionProps {
    scrollRef: React.MutableRefObject<number>;
}

/**
 * Section 4: ONE single unified liquid-glass water surface.
 * Its top wave edge feathers smoothly out of the white page above, so the water
 * peeks organically below Section 3 and expands directly into the full-bleed
 * water-glass footer background with zero seam or color cut.
 */
export default function WaterGlassFooterSection({ scrollRef }: WaterGlassFooterSectionProps) {
    return (
        <section
            id="get-started"
            data-section="footer"
            className="relative flex min-h-[118dvh] scroll-mt-20 flex-col justify-between overflow-hidden bg-[#0A0C12] text-white"
        >
            {/* Single unbroken WebGL2 surface rising seamlessly out of #0A0C12 to bottom */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
                <LiquidGlassCanvas mode="footer-full" speed={0.78} scrollRef={scrollRef} />
            </div>

            {/* Subtle legibility scrim behind top transparent nav, centered CTA, and bottom links */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[1]"
                style={{
                    background:
                        'linear-gradient(180deg, rgba(10, 12, 18, 0.58) 0%, rgba(10, 12, 18, 0) 20%), radial-gradient(ellipse 66% 48% at 50% 56%, rgba(10, 12, 18, 0.68) 0%, rgba(10, 12, 18, 0.34) 56%, rgba(10, 12, 18, 0) 100%), linear-gradient(180deg, rgba(10, 12, 18, 0) 78%, rgba(10, 12, 18, 0.54) 100%)',
                }}
            />

            <div className="relative z-10 mx-auto mt-auto mb-auto flex max-w-[660px] flex-col items-center px-5 pt-48 pb-16 text-center sm:px-10 sm:pt-56">
                <h2 className="seller-display-heading text-[clamp(2.9rem,5.8vw,4.9rem)] text-white">
                    Open your <br className="sm:hidden" />
                    shop <em>today</em>
                </h2>

                <p className="mt-4 max-w-[400px] text-[16.5px] leading-[1.6] text-white/95 [text-wrap:balance]">
                    10% flat commission. COD and Wallet included.
                </p>

                <div className="mt-8 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:justify-center sm:gap-3">
                    <a
                        href={getDomainUrl('seller', '/register')}
                        className="seller-btn-crimson w-full sm:w-auto"
                    >
                        Open your shop
                    </a>
                    <a
                        href={getDomainUrl('seller', '/login')}
                        className="seller-btn-glass-dark w-full sm:w-auto"
                    >
                        Sign in
                    </a>
                </div>
            </div>

            <footer className="relative z-10 w-full px-5 pb-6 pt-4 sm:px-10 lg:px-14">
                <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-2 border-t border-white/15 pt-4 text-[13.5px] sm:flex-row">
                    <div className="flex min-h-[44px] items-center gap-2.5">
                        <BagooLogo className="h-5 w-5" rounded="rounded-[5px]" />
                        <span className="font-semibold tracking-tight text-white">BagooPH</span>
                        <span className="text-white/45">/</span>
                        <span className="text-white/80">2026</span>
                    </div>

                    <nav
                        aria-label="BagooPH portals"
                        className="flex flex-wrap items-center justify-center gap-2 sm:gap-4 font-medium text-white/90"
                    >
                        <a
                            href={getDomainUrl('buyer', '/')}
                            className="inline-flex min-h-[44px] items-center px-2.5 transition-colors hover:text-white"
                        >
                            Marketplace
                        </a>
                        <a
                            href={getDomainUrl('courier', '/')}
                            className="inline-flex min-h-[44px] items-center px-2.5 transition-colors hover:text-white"
                        >
                            Courier
                        </a>
                        <a
                            href={getDomainUrl('hub', '/')}
                            className="inline-flex min-h-[44px] items-center px-2.5 transition-colors hover:text-white"
                        >
                            Logistics
                        </a>
                    </nav>
                </div>
            </footer>
        </section>
    );
}
