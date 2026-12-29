import React, { useEffect, useRef, useState } from 'react';
import { getDomainUrl } from '@/utils/domain';
import LiquidGlassCanvas from './LiquidGlassCanvas';

interface HeroSectionProps {
    revealed: boolean;
    scrollRef: React.MutableRefObject<number>;
}

/**
 * Section 1: Minimalist white-mode hero.
 * Left column holds the Instrument Serif display headline, one short sentence,
 * and flat crimson/outline buttons. Right side hosts the seamless curved
 * liquid-glass wave positioned strictly past the center header links so every
 * nav item stays >12:1 contrast on #FFFFFF, dissolving cleanly on scroll.
 */
export default function HeroSection({ revealed, scrollRef }: HeroSectionProps) {
    const waveLayerRef = useRef<HTMLDivElement>(null);
    const [isDesktop, setIsDesktop] = useState(
        () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true),
    );

    useEffect(() => {
        const mql = window.matchMedia('(min-width: 1024px)');
        const sync = () => setIsDesktop(mql.matches);
        sync();
        mql.addEventListener('change', sync);
        return () => mql.removeEventListener('change', sync);
    }, []);

    useEffect(() => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return;

        let frame = 0;
        const update = () => {
            const el = waveLayerRef.current;
            if (!el) return;
            const vh = Math.max(1, window.innerHeight);
            const raw = Math.min(1, Math.max(0, window.scrollY / (vh * 0.52)));
            const eased = 1 - Math.pow(1 - raw, 2.2);
            const opacity = Math.max(0, 1 - eased * 1.15);
            const translateX = eased * 64;
            const translateY = -eased * 20;
            const scale = 1 + eased * 0.04;

            el.style.opacity = opacity.toFixed(3);
            el.style.transform = `translate3d(${translateX.toFixed(1)}px, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
            frame = 0;
        };

        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };

        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            if (frame) cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, []);

    return (
        <section
            id="hero"
            data-section="hero"
            className="relative flex items-center overflow-x-clip bg-[#0A0C12] pt-28 pb-24 sm:pt-32 sm:pb-28 lg:min-h-[82dvh] lg:pt-32 lg:pb-44"
        >
            {/* Single responsive liquid-glass ribbon — emerges seamlessly from #0A0C12 and flows gently past the hero fold behind the peeking dashboard */}
            <div
                ref={waveLayerRef}
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 z-0 h-[310px] w-[72%] overflow-hidden will-change-transform lg:top-0 lg:-bottom-44 lg:h-auto lg:w-[50%] xl:-bottom-52 xl:w-[48%]"
            >
                <LiquidGlassCanvas
                    mode="hero-right"
                    speed={isDesktop ? 0.76 : 0.72}
                    scrollRef={scrollRef}
                />
                {isDesktop ? (
                    <div
                        className="absolute inset-0"
                        style={{
                            background:
                                'linear-gradient(180deg, rgba(10,12,18,0) 0%, rgba(10,12,18,0) 56%, rgba(10,12,18,0.45) 74%, rgba(10,12,18,0.88) 87%, rgba(10,12,18,1) 94%, rgba(10,12,18,1) 100%), linear-gradient(90deg, rgba(10,12,18,1) 0%, rgba(10,12,18,0.45) 14%, rgba(10,12,18,0) 34%)',
                        }}
                    />
                ) : (
                    <div
                        className="absolute inset-0"
                        style={{
                            background:
                                'linear-gradient(180deg, rgba(10,12,18,0.18) 0%, rgba(10,12,18,0.45) 58%, rgba(10,12,18,1) 96%), linear-gradient(90deg, rgba(10,12,18,1) 0%, rgba(10,12,18,0.85) 28%, rgba(10,12,18,0.15) 62%, rgba(10,12,18,0) 100%)',
                        }}
                    />
                )}
            </div>

            <div className="relative z-10 mx-auto w-full max-w-[1360px] px-5 sm:px-10 lg:px-14">
                <div className="grid grid-cols-1 items-center lg:grid-cols-12">
                    <div
                        className={`max-w-[620px] lg:col-span-6 transition-[opacity,transform] duration-500 ease-out ${
                            revealed ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                        }`}
                    >
                        <h1 className="seller-display-heading text-[clamp(2.7rem,5vw,4.85rem)] text-[#F8F9FC]">
                            Sell on BagooPH
                            <br />
                            <em className="block [text-wrap:balance] sm:inline sm:whitespace-nowrap">
                                Keep 90% of every sale
                            </em>
                        </h1>

                        <p className="mt-5 max-w-[390px] text-[16.5px] leading-[1.6] text-[#A3AAB8]">
                            One verified storefront with doorstep pickup and nationwide hub delivery.
                        </p>

                        <div className="mt-8 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                            <a
                                href={getDomainUrl('seller', '/register')}
                                className="seller-btn-crimson w-full sm:w-auto"
                            >
                                Open your shop
                            </a>
                            <a
                                href={getDomainUrl('seller', '/login')}
                                className="seller-btn-outline w-full sm:w-auto"
                            >
                                Sign in
                            </a>
                        </div>
                    </div>

                    <div className="hidden lg:col-span-6 lg:block" aria-hidden="true" />
                </div>
            </div>
        </section>
    );
}
