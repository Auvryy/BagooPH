import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Head } from '@inertiajs/react';
import { ArrowDown, ArrowRight, ArrowUpRight, CheckCircle2, Package, ScanLine, Store, Truck } from 'lucide-react';
import '../../../css/seller-landing.css';
import BagooLogo from '@/Components/BagooLogo';
import { getDomainUrl } from '@/utils/domain';
import SellerStoryScene, { IntroPhase } from '@/Components/Seller/Landing/SellerStoryScene';
import IntroTruckTransition, { IntroWipeHandle } from '@/Components/Seller/Landing/IntroTruckTransition';
import SellerLandingNav, { LandingChapter } from '@/Components/Seller/Landing/SellerLandingNav';
import LiquidGlassCard from '@/Components/Seller/Landing/LiquidGlassCard';
import EarningsPreviewWidget from '@/Components/Seller/Landing/EarningsPreviewWidget';

const CHAPTERS: LandingChapter[] = [
    { id: 'hero', label: 'Overview' },
    { id: 'pickup', label: 'Pickup' },
    { id: 'earnings', label: 'Earnings' },
    { id: 'delivery', label: 'Delivery' },
    { id: 'launch', label: 'Launch' },
];

const HERO_STATS = [
    { value: '90%', label: 'Seller share of product sales' },
    { value: '14', label: 'Master categories' },
    { value: 'COD & Wallet', label: 'Verified checkout options' },
];

const PICKUP_STEPS = [
    {
        icon: Package,
        title: 'Confirm & pack',
        detail: 'Accept orders, prepare items, and print one barcode waybill per parcel.',
    },
    {
        icon: ScanLine,
        title: 'Doorstep rider scan',
        detail: 'Your assigned pickup rider verifies and scans the waybill to take custody.',
    },
    {
        icon: Truck,
        title: 'Hub-to-hub tracking',
        detail: 'Follow parcels from the origin Bayan Hub through Mother Hubs to destination.',
    },
];

const SHOP_CAPABILITIES = [
    '14 Master Categories',
    'AI-Assisted Tags',
    'Variant SKUs',
    'Vouchers & Flash Sales',
];

const ONBOARDING_STEPS = [
    {
        step: '01',
        title: 'Register one shop',
        detail: 'Choose one approved master category and set your pickup address.',
    },
    {
        step: '02',
        title: 'Admin verification',
        detail: 'Submit identity and business records for platform review before selling.',
    },
    {
        step: '03',
        title: 'List & dispatch',
        detail: 'Publish products with variant stock, print waybills, and hand off to riders.',
    },
];

export default function Landing() {
    const scrollProgressRef = useRef<number>(0);
    const wipeRef = useRef<IntroWipeHandle | null>(null);
    const skipIntroRef = useRef<boolean>(false);

    const [phase, setPhase] = useState<IntroPhase>('loading');
    const [loadProgress, setLoadProgress] = useState<number>(0.08);
    const [activeChapter, setActiveChapter] = useState<string>('hero');
    const [webglFallback, setWebglFallback] = useState<boolean>(false);

    const handlePhaseChange = useCallback((next: IntroPhase) => {
        setPhase(next);
    }, []);

    const handleLoadProgress = useCallback((value: number) => {
        setLoadProgress(value);
    }, []);

    const handleWebGLFallback = useCallback(() => {
        setWebglFallback(true);
        setPhase('settled');
    }, []);

    const handleSkipIntro = useCallback(() => {
        skipIntroRef.current = true;
    }, []);

    // Track continuous scroll progress into a mutable ref (zero React re-renders per scroll frame!)
    useEffect(() => {
        const updateScroll = () => {
            const maxScroll = Math.max(
                document.documentElement.scrollHeight - window.innerHeight,
                1
            );
            scrollProgressRef.current = Math.max(0, Math.min(1, window.scrollY / maxScroll));
        };
        updateScroll();
        window.addEventListener('scroll', updateScroll, { passive: true });
        window.addEventListener('resize', updateScroll);
        return () => {
            window.removeEventListener('scroll', updateScroll);
            window.removeEventListener('resize', updateScroll);
        };
    }, []);

    // Lock scroll briefly during initial white logo preload only, unlock as soon as truck wipes/settles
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

    // Observe active section for minimal floating navigation & chapter dot rail
    useEffect(() => {
        const sections = CHAPTERS.map((c) => document.getElementById(c.id)).filter(
            (el): el is HTMLElement => el !== null
        );
        if (sections.length === 0) return;

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries
                    .filter((e) => e.isIntersecting)
                    .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
                if (visible[0]?.target.id) {
                    setActiveChapter(visible[0].target.id);
                }
            },
            {
                rootMargin: '-42% 0px -42% 0px',
                threshold: [0.05, 0.25, 0.5],
            }
        );

        sections.forEach((s) => observer.observe(s));
        return () => observer.disconnect();
    }, []);

    const scrollToSection = (id: string) => {
        const el = document.getElementById(id);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const isSkyFooter = activeChapter === 'launch';
    const navVisible = phase === 'settled' || webglFallback;

    return (
        <div className="seller-landing-root selection:bg-[#E00D42] selection:text-white">
            <Head title="BagooPH Seller — Sell to Every Door" />

            {/* Persistent Full-Viewport 3D World Canvas */}
            {!webglFallback ? (
                <SellerStoryScene
                    scrollProgressRef={scrollProgressRef}
                    wipeRef={wipeRef}
                    onPhaseChange={handlePhaseChange}
                    onLoadProgress={handleLoadProgress}
                    onWebGLFallback={handleWebGLFallback}
                    skipIntroRef={skipIntroRef}
                />
            ) : (
                <div
                    aria-hidden="true"
                    className="fixed inset-0 z-0"
                    style={{
                        background:
                            'linear-gradient(180deg, #5F9ACA 0%, #B8D7EE 48%, #F4F6F9 100%)',
                    }}
                />
            )}

            {/* Seamless Beat 0-2 Intro Overlay: Logo -> 3D Truck -> Fluted Glass Curtain Wipe */}
            {!webglFallback && (
                <IntroTruckTransition
                    ref={wipeRef}
                    phase={phase}
                    progress={loadProgress}
                    onSkip={handleSkipIntro}
                />
            )}

            {/* Minimal Liquid-Glass Top Navigation & Right-Edge Chapter Dot Rail */}
            <SellerLandingNav
                chapters={CHAPTERS}
                activeId={activeChapter}
                isSkyFooter={isSkyFooter}
                onNavigate={scrollToSection}
                visible={navVisible}
            />

            {/* Continuous 5-Chapter Scroll Choreography Layered Over the 3D World */}
            <main
                className={`relative z-10 transition-opacity duration-500 ${
                    navVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`}
            >
                {/* SECTION 1 — HERO (Desktop - 4): Sunlit Neighborhood & Winding Road */}
                <section
                    id="hero"
                    className="relative flex min-h-[118vh] flex-col justify-start lg:justify-center px-5 sm:px-8 lg:px-12 pt-[38vh] pb-16 lg:py-24"
                >
                    {/* Whisper-soft left-edge daylight contrast veil so condensed headline pops over background */}
                    <div
                        aria-hidden="true"
                        className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-[56%] bg-gradient-to-r from-[#F3F7FB]/90 via-[#F3F7FB]/62 to-transparent"
                    />
                    <div className="relative mx-auto w-full max-w-[1160px]">
                        <div className="mobile-hero-glass max-w-[500px] lg:max-w-[520px]">
                            <div className="liquid-glass-chip inline-flex items-center gap-2 px-3.5 py-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#E00D42]" />
                                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#334155]">
                                    BagooPH Seller
                                </span>
                            </div>

                            <h1 className="seller-display-title mt-5 text-[clamp(3.6rem,7.2vw,6.15rem)] text-[#0F172A]">
                                Sell to
                                <br />
                                every door.
                            </h1>

                            <p className="mt-5 max-w-[430px] text-[15.5px] sm:text-[17px] leading-relaxed text-[#334155]">
                                One approved storefront, doorstep courier pickup, and tracked hub
                                delivery across the Philippines.
                            </p>

                            <div className="mt-7 flex flex-wrap items-center gap-3">
                                <a
                                    href={getDomainUrl('seller', '/register')}
                                    className="seller-cta-crimson inline-flex items-center gap-2 px-6 py-3 text-[13.5px] font-semibold"
                                >
                                    Open your shop
                                    <ArrowRight className="h-4 w-4" />
                                </a>
                                <a
                                    href={getDomainUrl('seller', '/login')}
                                    className="liquid-glass-pill inline-flex items-center gap-2 px-5 py-3 text-[13.5px] font-semibold text-[#0F172A] transition hover:bg-white/90"
                                >
                                    Sign in
                                </a>
                                <button
                                    type="button"
                                    onClick={() => scrollToSection('pickup')}
                                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-semibold text-[#334155] hover:text-[#0F172A] transition"
                                >
                                    Scroll
                                    <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            {/* Minimal Liquid-Glass 3-Stat Bar */}
                            <LiquidGlassCard className="mt-9 max-w-[470px] px-5 py-4">
                                <div className="grid grid-cols-3 gap-3 sm:gap-5">
                                    {HERO_STATS.map((item) => (
                                        <div key={item.label}>
                                            <p className="text-[17px] sm:text-[20px] font-extrabold tracking-[-0.03em] text-[#0F172A] leading-tight">
                                                {item.value}
                                            </p>
                                            <p className="mt-1 text-[11px] leading-snug text-[#475569]">
                                                {item.label}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </LiquidGlassCard>
                        </div>
                    </div>
                </section>

                {/* SECTION 2 — PICKUP (Desktop - 5): Open Truck Rear & Smiling Courier Thumbs-Up */}
                <section
                    id="pickup"
                    className="relative flex min-h-[135vh] flex-col justify-start lg:justify-center px-5 sm:px-8 lg:px-12 pt-[42vh] pb-16 lg:py-28"
                >
                    <div className="mx-auto w-full max-w-[1160px]">
                        <LiquidGlassCard
                            flutedEdge
                            className="max-w-[490px] p-6 sm:p-8"
                        >
                            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C20836]">
                                01 / Doorstep Pickup
                            </p>
                            <h2 className="seller-display-title mt-3 text-[clamp(2.85rem,5vw,4.35rem)] text-[#0F172A]">
                                Pack once.
                                <br />
                                We carry the rest.
                            </h2>
                            <p className="mt-4 text-[14.5px] sm:text-[15.5px] leading-relaxed text-[#334155]">
                                Prepare each order inside your seller dashboard, attach one barcode
                                waybill, and let a verified BagooPH rider scan and pick up from
                                your doorstep.
                            </p>

                            <div className="mt-6 space-y-3">
                                {PICKUP_STEPS.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <div
                                            key={item.title}
                                            className="flex items-start gap-3.5 rounded-[18px] bg-white/62 p-3.5 border border-white/80"
                                        >
                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#FDF2F4] text-[#C20836]">
                                                <Icon className="h-4.5 w-4.5" />
                                            </div>
                                            <div>
                                                <h3 className="text-[13.5px] font-bold text-[#0F172A]">
                                                    {item.title}
                                                </h3>
                                                <p className="mt-0.5 text-[12.5px] leading-snug text-[#475569]">
                                                    {item.detail}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </LiquidGlassCard>
                    </div>
                </section>

                {/* SECTION 3 — STOREFRONT & EARNINGS (Desktop - 6): Hero Parcel Transition */}
                <section
                    id="earnings"
                    className="relative flex min-h-[135vh] flex-col justify-start lg:justify-center px-5 sm:px-8 lg:px-12 pt-[42vh] pb-16 lg:py-28"
                >
                    <div className="mx-auto w-full max-w-[1160px]">
                        <LiquidGlassCard
                            flutedEdge
                            className="max-w-[495px] p-6 sm:p-8"
                        >
                            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C20836]">
                                02 / Storefront & Earnings
                            </p>
                            <h2 className="seller-display-title mt-3 text-[clamp(2.85rem,5vw,4.35rem)] text-[#0F172A]">
                                Keep 90% of
                                <br />
                                every sale.
                            </h2>
                            <p className="mt-4 text-[14.5px] sm:text-[15.5px] leading-relaxed text-[#334155]">
                                Run one focused shop under your approved master category with
                                straight product-split accounting. Adjust the sale price to preview
                                your exact split.
                            </p>

                            <div className="mt-6">
                                <EarningsPreviewWidget />
                            </div>

                            <div className="mt-5 flex flex-wrap gap-2">
                                {SHOP_CAPABILITIES.map((cap) => (
                                    <span
                                        key={cap}
                                        className="liquid-glass-chip inline-flex items-center gap-1.5 px-3 py-1 text-[11.5px] font-semibold text-[#334155]"
                                    >
                                        <Store className="h-3 w-3 text-[#E00D42]" />
                                        {cap}
                                    </span>
                                ))}
                            </div>
                        </LiquidGlassCard>
                    </div>
                </section>

                {/* SECTION 4 — DOORSTEP COMPLETION (Desktop - 7): Parcel on Customer Doorstep */}
                <section
                    id="delivery"
                    className="relative flex min-h-[130vh] flex-col justify-start lg:justify-center px-5 sm:px-8 lg:px-12 pt-[42vh] pb-16 lg:py-28"
                >
                    <div className="mx-auto w-full max-w-[1160px]">
                        <LiquidGlassCard
                            flutedEdge
                            className="max-w-[495px] p-6 sm:p-8"
                        >
                            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C20836]">
                                03 / Doorstep Completion
                            </p>
                            <h2 className="seller-display-title mt-3 text-[clamp(2.85rem,5vw,4.35rem)] text-[#0F172A]">
                                Delivered.
                                <br />
                                Verified. Settled.
                            </h2>
                            <p className="mt-4 text-[14.5px] sm:text-[15.5px] leading-relaxed text-[#334155]">
                                Version-two orders complete automatically once proof of delivery and
                                payment evidence are verified—supporting doorstep delivery, Bayan
                                Hub self-pickup, and tracked reverse custody for returns.
                            </p>

                            <div className="mt-6">
                                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#475569] mb-3">
                                    Start in three steps
                                </p>
                                <div className="space-y-2.5">
                                    {ONBOARDING_STEPS.map((s) => (
                                        <div
                                            key={s.step}
                                            className="flex items-start gap-3.5 rounded-[18px] bg-white/62 p-3.5 border border-white/80"
                                        >
                                            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-[11px] font-bold text-white tabular-nums">
                                                {s.step}
                                            </span>
                                            <div>
                                                <h3 className="text-[13.5px] font-bold text-[#0F172A] flex items-center gap-1.5">
                                                    {s.title}
                                                    <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                                                </h3>
                                                <p className="mt-0.5 text-[12.5px] leading-snug text-[#475569]">
                                                    {s.detail}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </LiquidGlassCard>
                    </div>
                </section>

                {/* SECTION 5 — FOOTER OVER PITCHED ROOF & AZURE SKY (Desktop - 8 + DAKDO Palette) */}
                <section
                    id="launch"
                    className="relative flex min-h-[115vh] flex-col justify-between px-5 sm:px-8 pt-28 pb-8 sm:pb-10"
                >
                    <div className="mx-auto my-auto max-w-[780px] text-center">
                        <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 border border-white/35 backdrop-blur-md">
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-white">
                                Start Selling on BagooPH
                            </span>
                        </div>

                        <h2 className="seller-display-title seller-on-sky mt-6 text-[clamp(3.6rem,8.4vw,6.8rem)]">
                            Open your
                            <br />
                            Bagoo shop.
                        </h2>

                        <p className="mx-auto mt-5 max-w-[460px] text-[15.5px] sm:text-[17px] leading-relaxed text-white/95 drop-shadow-[0_2px_12px_rgba(15,42,72,0.3)]">
                            Register your shop in minutes and hand off your first parcel from your
                            doorstep.
                        </p>

                        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                            <a
                                href={getDomainUrl('seller', '/register')}
                                className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-[14px] font-bold text-[#0F172A] shadow-[0_16px_36px_-12px_rgba(10,30,52,0.38)] transition hover:bg-[#F8FAFC] hover:-translate-y-0.5 active:scale-[0.98]"
                            >
                                Create seller account
                                <ArrowUpRight className="h-4 w-4 text-[#E00D42]" />
                            </a>
                            <a
                                href={getDomainUrl('seller', '/login')}
                                className="liquid-glass-dock-dark inline-flex items-center gap-2 px-7 py-3.5 text-[14px] font-semibold text-white transition hover:bg-white/20"
                            >
                                Merchant sign in
                            </a>
                        </div>
                    </div>

                    {/* Minimal Floating Liquid-Glass Ecosystem Footer Dock with Subtle Fluted Sheen */}
                    <footer className="relative mx-auto mt-20 w-full max-w-[920px] overflow-hidden liquid-glass-dock-dark px-5 py-3.5 text-white">
                        <div
                            aria-hidden="true"
                            className="fluted-footer-rail pointer-events-none absolute inset-0 opacity-40"
                        />
                        <div className="relative flex flex-col sm:flex-row items-center justify-between gap-3.5 text-[12.5px]">
                            <div className="flex items-center gap-2.5">
                                <BagooLogo className="h-5 w-5" rounded="rounded-[6px]" />
                                <span className="font-bold tracking-tight text-white">
                                    BagooPH Seller
                                </span>
                                <span className="text-white/45">/</span>
                                <span className="text-white/80">
                                    © 2026 BagooPH
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-center gap-5 font-medium text-white/90">
                                <a
                                    href={getDomainUrl('buyer', '/')}
                                    className="hover:text-white transition"
                                >
                                    Marketplace
                                </a>
                                <a
                                    href={getDomainUrl('courier', '/')}
                                    className="hover:text-white transition"
                                >
                                    Courier
                                </a>
                                <a
                                    href={getDomainUrl('hub', '/')}
                                    className="hover:text-white transition"
                                >
                                    Logistics
                                </a>
                                <a
                                    href={getDomainUrl('admin', '/')}
                                    className="hover:text-white transition"
                                >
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
