import React, { useEffect, useRef } from 'react';

interface DashboardShowcaseSectionProps {
    imageSrc: string;
}

/**
 * Section 2: Real Seller Dashboard screenshot peeking from the bottom of the hero.
 * Smooth scroll-driven 3D perspective gently tilts it upright (`11deg -> 0deg -> -3deg`).
 * Zero decorative browser chrome, zero fake status pills, minimalist centered caption below.
 */
export default function DashboardShowcaseSection({ imageSrc }: DashboardShowcaseSectionProps) {
    const sectionRef = useRef<HTMLElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return;

        let raf = 0;
        const update = () => {
            const section = sectionRef.current;
            const frame = frameRef.current;
            if (!section || !frame) return;

            const rect = section.getBoundingClientRect();
            const vh = Math.max(1, window.innerHeight);

            const raw = (vh * 0.94 - rect.top) / (vh * 1.15);
            const p = Math.min(1, Math.max(0, raw));

            let rotateX = 0;
            let scale = 1;
            let translateY = 0;

            if (p <= 0.56) {
                const t = p / 0.56;
                const eased = 1 - Math.pow(1 - t, 2.3);
                rotateX = 11 * (1 - eased);
                scale = 0.95 + 0.05 * eased;
                translateY = 14 * (1 - eased);
            } else {
                const t = (p - 0.56) / 0.44;
                const eased = t * t;
                rotateX = -3.2 * eased;
                scale = 1 - 0.02 * eased;
                translateY = -8 * eased;
            }

            frame.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
            raf = 0;
        };

        const onScroll = () => {
            if (!raf) raf = requestAnimationFrame(update);
        };

        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            if (raf) cancelAnimationFrame(raf);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, []);

    return (
        <section
            ref={sectionRef}
            id="dashboard"
            data-section="dashboard"
            className="relative z-20 scroll-mt-20 pb-20 sm:pb-24 lg:pb-28"
        >
            <div className="mx-auto max-w-[1160px] px-5 sm:px-8 lg:px-12 -mt-12 sm:-mt-20 lg:-mt-24">
                <div className="[perspective:1400px]">
                    <div
                        ref={frameRef}
                        className="origin-top overflow-hidden rounded-[14px] sm:rounded-[18px] border border-[#141418]/[0.10] bg-white shadow-[0_24px_60px_-28px_rgba(20,20,24,0.18)] will-change-transform"
                    >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-[#F6F6F7]">
                            <img
                                src={imageSrc}
                                alt="BagooPH Seller Dashboard showing sales totals, order queue, and inventory"
                                className="h-full w-full object-cover object-top"
                                loading="eager"
                                decoding="async"
                            />
                        </div>
                    </div>
                </div>

                <div className="mx-auto mt-12 sm:mt-16 max-w-[520px] text-center">
                    <h2 className="seller-display-heading text-[clamp(2.2rem,4vw,3.4rem)] text-[#141418]">
                        Your whole shop, <em className="whitespace-nowrap">in one view</em>
                    </h2>
                    <p className="mt-3 text-[16px] leading-[1.6] text-[#4C505C] [text-wrap:balance]">
                        Orders, inventory, waybills, and payouts together.
                    </p>
                </div>
            </div>
        </section>
    );
}
