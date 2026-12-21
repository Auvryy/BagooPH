import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head } from '@inertiajs/react';
import '../../../css/seller-landing.css';
import BagooLogo from '@/Components/BagooLogo';
import { getDomainUrl } from '@/utils/domain';
import SellerCinemaStage, { IntroPhase } from '@/Components/Seller/Landing/SellerCinemaStage';
import IntroTruckTransition from '@/Components/Seller/Landing/IntroTruckTransition';
import SellerLandingNav, { LandingChapter } from '@/Components/Seller/Landing/SellerLandingNav';

const CHAPTERS: LandingChapter[] = [
    { id: 'hero', label: 'Overview' },
    { id: 'pickup', label: 'Pickup' },
    { id: 'earnings', label: 'Earnings' },
    { id: 'delivery', label: 'Delivery' },
    { id: 'launch', label: 'Launch' },
];

function chapterForProgress(p: number): string {
    if (p < 0.15) return 'hero';
    if (p < 0.40) return 'pickup';
    if (p < 0.65) return 'earnings';
    if (p < 0.86) return 'delivery';
    return 'launch';
}

export default function Landing() {
    const scrollProgressRef = useRef<number>(0);

    const instantSkip = useMemo(() => {
        if (typeof window === 'undefined') return false;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const params = new URLSearchParams(window.location.search);
        return reduced || params.get('skipIntro') === '1';
    }, []);

    const phaseRef = useRef<IntroPhase>(instantSkip ? 'settled' : 'loading');
    const [phase, setPhase] = useState<IntroPhase>(instantSkip ? 'settled' : 'loading');
    const [loadProgress, setLoadProgress] = useState<number>(0.1);
    const [scrollPct, setScrollPct] = useState<number>(0);
    const [webglFallback, setWebglFallback] = useState<boolean>(false);

    const handlePhaseChange = useCallback((next: IntroPhase) => {
        phaseRef.current = next;
        setPhase(next);
    }, []);

    const handleLoadProgress = useCallback((value: number) => {
        setLoadProgress(value);
    }, []);

    const handleReady = useCallback(() => {
        if (instantSkip) {
            phaseRef.current = 'settled';
            setPhase('settled');
        }
    }, [instantSkip]);

    const handleWebGLFallback = useCallback(() => {
        setWebglFallback(true);
        phaseRef.current = 'settled';
        setPhase('settled');
    }, []);

    const handleSkipIntro = useCallback(() => {
        phaseRef.current = 'settled';
        setPhase('settled');
    }, []);

    // Continuously track native browser scroll [0..1] for deterministic WebGL camera choreography
    useEffect(() => {
        let ticking = false;
        const update = () => {
            const maxScroll = Math.max(
                document.documentElement.scrollHeight - window.innerHeight,
                1
            );
            const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
            scrollProgressRef.current = p;
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(() => {
                    setScrollPct(p);
                    ticking = false;
                });
            }
        };
        update();
        window.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update);
        return () => {
            window.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
        };
    }, []);

    // Hold scroll briefly only while the Beat 0-1 logo-to-truck intro plays
    useEffect(() => {
        if (phase === 'loading' || phase === 'morph') {
            document.documentElement.style.overflow = 'hidden';
        } else {
            document.documentElement.style.overflow = '';
        }
        return () => {
            document.documentElement.style.overflow = '';
        };
    }, [phase]);

    const scrollToSection = (id: string) => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const activeChapter = chapterForProgress(scrollPct);
    const isSkyFooter = activeChapter === 'launch' || scrollPct > 0.85;
    const contentVisible = phase === 'settled' || webglFallback;

    return (
        <div className="seller-landing-root selection:bg-[#E00D42] selection:text-white">
            <Head title="BagooPH Seller — Open Your Shop" />

            {/* Full-viewport 1-draw-call WebGL GLSL Fluted Optical Glass & Camera Cinema Stage */}
            {!webglFallback ? (
                <SellerCinemaStage
                    scrollProgressRef={scrollProgressRef}
                    phaseRef={phaseRef}
                    onLoadProgress={handleLoadProgress}
                    onReady={handleReady}
                    onPhaseChange={handlePhaseChange}
                    onWebGLFallback={handleWebGLFallback}
                    instantSkip={instantSkip}
                />
            ) : (
                <div
                    aria-hidden="true"
                    className="fixed inset-0 z-0 bg-cover bg-center"
                    style={{
                        backgroundImage: `url('/images/seller-landing/hero-birdseye.webp')`,
                    }}
                />
            )}

            {/* Beat 0 (Desktop - 1): Crisp white BagooPH vector logo preloader */}
            {!webglFallback && !instantSkip && (
                <IntroTruckTransition
                    loadProgress={loadProgress}
                    phase={phase}
                    onSkip={handleSkipIntro}
                />
            )}

            {/* Whisper-clean borderless top navigation */}
            <SellerLandingNav
                chapters={CHAPTERS}
                activeId={activeChapter}
                isSkyFooter={isSkyFooter}
                scrollProgress={scrollPct}
                onNavigate={scrollToSection}
                visible={contentVisible}
            />

            {/* Editorial Scroll Story over the Live Studio Cinema Stage */}
            <main
                className={`relative z-10 transition-opacity duration-200 ${
                    contentVisible
                        ? 'opacity-100 pointer-events-auto'
                        : 'opacity-0 pointer-events-none'
                }`}
            >
                {/* BEAT 3 (Desktop - 4): Bird's-Eye Neighborhood & Curved Road Hero */}
                <section
                    id="hero"
                    className="relative grid min-h-[100dvh] lg:min-h-[112dvh] grid-cols-1 lg:grid-cols-12 items-end lg:items-center px-6 sm:px-10 lg:px-14 pt-[43dvh] pb-12 lg:py-24 mx-auto max-w-[1320px]"
                >
                    <div className="lg:col-span-5 max-w-[440px]">
                        <h1 className="seller-display-heading text-[clamp(2.4rem,4.9vw,4.35rem)]">
                            Run your shop.
                            <br />
                            We handle the road.
                        </h1>

                        <p className="mt-4 sm:mt-5 max-w-[390px] text-[15px] sm:text-[17px] leading-[1.6] text-[#4A5362]">
                            One verified BagooPH storefront with doorstep rider pickup and tracked
                            hub delivery across the Philippines.
                        </p>

                        <div className="mt-7 sm:mt-8 flex flex-wrap items-center gap-6 sm:gap-7">
                            <a
                                href={getDomainUrl('seller', '/register')}
                                className="seller-cta-primary inline-flex items-center px-6 py-3 text-[14px] font-semibold"
                            >
                                Open your shop
                            </a>
                            <a
                                href={getDomainUrl('seller', '/login')}
                                className="seller-link-quiet text-[14px] font-semibold"
                            >
                                Sign in
                            </a>
                        </div>
                    </div>
                </section>

                {/* BEAT 4 (Desktop - 5): Zoom Down Road into Open Rear Truck & Smiling Courier */}
                <section
                    id="pickup"
                    className="relative grid min-h-[100dvh] lg:min-h-[118dvh] grid-cols-1 lg:grid-cols-12 items-end lg:items-center px-6 sm:px-10 lg:px-14 pt-[45dvh] pb-14 lg:py-24 mx-auto max-w-[1320px]"
                >
                    <div className="lg:col-span-5 max-w-[420px]">
                        <h2 className="seller-display-heading text-[clamp(2.15rem,4.1vw,3.6rem)]">
                            Hand off at your doorstep.
                        </h2>

                        <p className="mt-3.5 sm:mt-4 max-w-[385px] text-[15px] sm:text-[16.5px] leading-[1.6] text-[#3B4452]">
                            Confirm the order, print one A6 barcode waybill, and let an assigned
                            rider scan it at your door.
                        </p>

                        <p className="mt-4 sm:mt-5 max-w-[385px] border-t border-[#14171F]/14 pt-3.5 sm:pt-4 text-[13.5px] sm:text-[14px] leading-[1.55] text-[#525B6B]">
                            Every parcel moves under scanned custody from your pickup address
                            through regional Bayan and Mother Hubs.
                        </p>
                    </div>
                </section>

                {/* BEAT 5 (Desktop - 6): Zoom into Branded Kraft Parcel — Clear Seller Economics */}
                <section
                    id="earnings"
                    className="relative grid min-h-[100dvh] lg:min-h-[118dvh] grid-cols-1 lg:grid-cols-12 items-end lg:items-center px-6 sm:px-10 lg:px-14 pt-[45dvh] pb-14 lg:py-24 mx-auto max-w-[1320px]"
                >
                    <div className="lg:col-span-5 max-w-[420px]">
                        <h2 className="seller-display-heading text-[clamp(2.15rem,4.1vw,3.6rem)]">
                            Keep 90% of every item sold.
                        </h2>

                        <p className="mt-3.5 sm:mt-4 max-w-[380px] text-[15px] sm:text-[16.5px] leading-[1.6] text-[#3B4452]">
                            Platform commission stays flat at 10% of product sales, with shipping
                            and handling always accounted separately.
                        </p>

                        <div className="mt-6 sm:mt-7 grid max-w-[380px] grid-cols-2 gap-5 border-t border-[#14171F]/14 pt-4 sm:pt-5">
                            <div>
                                <p className="seller-display-heading text-[24px] sm:text-[28px] tabular-nums">
                                    90%
                                </p>
                                <p className="mt-1 text-[13px] sm:text-[13.5px] text-[#525B6B]">
                                    Seller product share
                                </p>
                            </div>
                            <div>
                                <p className="seller-display-heading text-[22px] sm:text-[28px] whitespace-nowrap">
                                    COD &amp; Wallet
                                </p>
                                <p className="mt-1 text-[13px] sm:text-[13.5px] text-[#525B6B]">
                                    Supported nationwide
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* BEAT 6 (Desktop - 7): Branded Parcel on Sunlit Doorstep — Verified Completion */}
                <section
                    id="delivery"
                    className="relative grid min-h-[100dvh] lg:min-h-[118dvh] grid-cols-1 lg:grid-cols-12 items-end lg:items-center px-6 sm:px-10 lg:px-14 pt-[45dvh] pb-14 lg:py-24 mx-auto max-w-[1320px]"
                >
                    <div className="lg:col-span-5 max-w-[420px]">
                        <h2 className="seller-display-heading text-[clamp(2.15rem,4.1vw,3.6rem)]">
                            Verified at the buyer&apos;s door.
                        </h2>

                        <p className="mt-3.5 sm:mt-4 max-w-[385px] text-[15px] sm:text-[16.5px] leading-[1.6] text-[#3B4452]">
                            Once delivery proof and payment are confirmed at the doorstep or a Bayan
                            Hub counter, your order settles automatically.
                        </p>

                        <p className="mt-4 sm:mt-5 max-w-[385px] border-t border-[#14171F]/14 pt-3.5 sm:pt-4 text-[13.5px] sm:text-[14px] leading-[1.55] text-[#525B6B]">
                            Register one shop in your category, submit your ID and business permit
                            for review, and ship once approved.
                        </p>
                    </div>
                </section>

                {/* BEAT 7 (Desktop - 8): Continuous Upward Tilt Over Pitched Roof Into Azure Sky */}
                <section
                    id="launch"
                    className="relative flex min-h-[100dvh] flex-col justify-between pt-28 sm:pt-32 lg:pt-28"
                >
                    <div className="mx-auto max-w-[680px] px-6 sm:px-10 text-center">
                        <h2 className="seller-display-heading seller-on-sky text-[clamp(2.25rem,5.1vw,4.35rem)]">
                            Ready to open your shop?
                        </h2>

                        <p className="mx-auto mt-4 sm:mt-5 max-w-[440px] text-[15px] sm:text-[17px] leading-[1.6] text-white/95 drop-shadow-[0_2px_12px_rgba(18,52,92,0.28)]">
                            Set your pickup address, complete verification, and ship your first
                            order from your door.
                        </p>

                        <div className="mt-7 sm:mt-9 flex flex-wrap items-center justify-center gap-6">
                            <a
                                href={getDomainUrl('seller', '/register')}
                                className="inline-flex items-center rounded-full bg-white px-7 py-3.5 text-[14px] font-semibold text-[#14171F] shadow-[0_10px_28px_-10px_rgba(12,38,68,0.32)] transition-colors hover:bg-[#F6F4EF] active:scale-[0.97]"
                            >
                                Create seller account
                            </a>
                            <a
                                href={getDomainUrl('seller', '/login')}
                                className="text-[14px] font-semibold text-white underline underline-offset-4 decoration-white/60 hover:decoration-white transition-colors"
                            >
                                Sign in
                            </a>
                        </div>
                    </div>

                    <footer
                        className="mt-auto w-full px-6 sm:px-10 lg:px-14 pt-16 pb-7 sm:pb-8 text-white"
                        style={{
                            background:
                                'linear-gradient(180deg, rgba(20, 23, 31, 0) 0%, rgba(20, 23, 31, 0.56) 52%, rgba(20, 23, 31, 0.88) 100%)',
                        }}
                    >
                        <div className="mx-auto max-w-[1200px] border-t border-white/20 pt-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px]">
                            <div className="flex items-center gap-2.5">
                                <BagooLogo className="h-5 w-5" rounded="rounded-[5px]" />
                                <span className="font-semibold tracking-tight text-white">
                                    BagooPH Seller
                                </span>
                                <span className="text-white/40">/</span>
                                <span className="text-white/80">© 2026 BagooPH</span>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-6 font-medium text-white/85">
                                <a href={getDomainUrl('buyer', '/')} className="hover:text-white transition-colors">
                                    Marketplace
                                </a>
                                <a href={getDomainUrl('courier', '/')} className="hover:text-white transition-colors">
                                    Courier
                                </a>
                                <a href={getDomainUrl('hub', '/')} className="hover:text-white transition-colors">
                                    Logistics
                                </a>
                                <a href={getDomainUrl('admin', '/')} className="hover:text-white transition-colors">
                                    Admin
                                </a>
                            </div>
                        </div>
                    </footer>
                </section>
            </main>
        </div>
    );
}
