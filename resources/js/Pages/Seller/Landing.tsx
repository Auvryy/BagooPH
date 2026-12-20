import React, { useEffect, useRef, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { motion, useScroll } from 'framer-motion';
import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react';
import BagooLogo from '@/Components/BagooLogo';
import { getDomainUrl } from '@/utils/domain';
import HaloHorizonCanvas from '@/Components/Seller/Landing/HaloHorizonCanvas';
import HorizonPortalReveal from '@/Components/Seller/Landing/HorizonPortalReveal';
import DispatchWaterfallDeck from '@/Components/Seller/Landing/DispatchWaterfallDeck';
import NetworkMapAndControls from '@/Components/Seller/Landing/NetworkMapAndControls';
import ArchitecturalEconomics from '@/Components/Seller/Landing/ArchitecturalEconomics';
import FloatingChapterDock, {
    ChapterItem,
} from '@/Components/Seller/Landing/FloatingChapterDock';

const CHAPTERS: ChapterItem[] = [
    { id: 'intro', index: '00', label: 'Intro', theme: 'dark' },
    { id: 'portal', index: '01', label: 'Console', theme: 'dark' },
    { id: 'dispatch', index: '02', label: 'Dispatch', theme: 'dark' },
    { id: 'network', index: '03', label: 'Network', theme: 'dark' },
    { id: 'economics', index: '04', label: 'Economics', theme: 'light' },
    { id: 'launch', index: '05', label: 'Launch', theme: 'dark' },
];

const HERO_PROOF = [
    { figure: '90%', caption: 'kept on every completed order' },
    { figure: '18 min', caption: 'median doorstep rider pickup' },
    { figure: '₱0', caption: 'monthly or listing fees' },
];

export default function Landing() {
    const heroRef = useRef<HTMLElement | null>(null);
    const [heroScroll, setHeroScroll] = useState(0);
    const [activeChapter, setActiveChapter] = useState<string>('intro');
    const [scrolledDown, setScrolledDown] = useState(false);

    const { scrollYProgress: heroProgress } = useScroll({
        target: heroRef,
        offset: ['start start', 'end start'],
    });

    useEffect(() => {
        const unsubscribe = heroProgress.on('change', (latest) => {
            setHeroScroll(Math.max(0, Math.min(1, latest)));
        });
        return () => unsubscribe();
    }, [heroProgress]);

    useEffect(() => {
        const onScroll = () => setScrolledDown(window.scrollY > 36);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    // Track active chapter for adaptive top bar & floating bottom dock
    useEffect(() => {
        const elements = CHAPTERS.map((c) => document.getElementById(c.id)).filter(
            (el): el is HTMLElement => el !== null
        );
        if (elements.length === 0) return;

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
                rootMargin: '-32% 0px -48% 0px',
                threshold: [0.05, 0.2, 0.45],
            }
        );

        elements.forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, []);

    const isLightNav = activeChapter === 'economics';

    const scrollToSection = (id: string) => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <div className="min-h-screen bg-[#07070A] text-white selection:bg-[#E00D42] selection:text-white overflow-x-clip">
            <Head title="BagooPH Seller — Built for Merchants Who Move Fast" />

            {/* Minimal Adaptive Navigation Bar */}
            <motion.header
                initial={{ opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className={`fixed top-0 inset-x-0 z-50 transition-colors duration-300 ${
                    scrolledDown
                        ? isLightNav
                            ? 'bg-[#F3F3F6]/85 border-b border-black/[0.06] backdrop-blur-xl text-[#111216]'
                            : 'bg-[#07070A]/75 border-b border-white/[0.07] backdrop-blur-xl text-white'
                        : 'bg-transparent text-white'
                }`}
            >
                <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between px-4 sm:px-8">
                    <Link href="/" className="flex items-center gap-2.5 group">
                        <BagooLogo className="h-7 w-7" rounded="rounded-[7px]" />
                        <span className="text-[14px] font-semibold tracking-tight">
                            Bagoo<span className="text-[#E00D42]">PH</span>
                        </span>
                        <span
                            className={`hidden sm:inline-block font-mono text-[10px] uppercase tracking-[0.18em] pl-2 border-l ${
                                isLightNav
                                    ? 'border-black/15 text-zinc-500'
                                    : 'border-white/15 text-zinc-400'
                            }`}
                        >
                            Seller
                        </span>
                    </Link>

                    <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium">
                        {[
                            { id: 'portal', label: 'Console' },
                            { id: 'dispatch', label: 'Dispatch' },
                            { id: 'network', label: 'Network' },
                            { id: 'economics', label: 'Economics' },
                        ].map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => scrollToSection(item.id)}
                                className={`transition-colors ${
                                    activeChapter === item.id
                                        ? isLightNav
                                            ? 'text-[#111216]'
                                            : 'text-white'
                                        : isLightNav
                                          ? 'text-zinc-500 hover:text-[#111216]'
                                          : 'text-zinc-400 hover:text-white'
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </nav>

                    <div className="flex items-center gap-2.5">
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition ${
                                isLightNav
                                    ? 'text-zinc-700 hover:bg-black/5'
                                    : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                            }`}
                        >
                            Sign in
                        </a>
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                                isLightNav
                                    ? 'bg-[#111216] text-white hover:bg-zinc-800'
                                    : 'bg-white text-zinc-950 hover:bg-zinc-200'
                            }`}
                        >
                            Open store
                            <ArrowRight className="h-3.5 w-3.5" />
                        </a>
                    </div>
                </div>
            </motion.header>

            {/* ACT I: Cinematic First-Load Obsidian Hero with Three.js Luminous Halo Horizon */}
            <section
                id="intro"
                ref={heroRef}
                className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden pt-28 pb-20 px-4 sm:px-8"
            >
                {/* Live Three.js GLSL Halo Horizon */}
                <HaloHorizonCanvas
                    scrollProgress={heroScroll}
                    variant="hero"
                    className="absolute inset-0 z-0"
                />

                {/* Top spacer for balanced vertical optical center */}
                <div className="h-4 sm:h-8" />

                {/* Hero Centerpiece with Choreographed First-Load Reveal */}
                <div className="relative z-10 mx-auto max-w-[820px] text-center">
                    <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-1.5 backdrop-blur-md"
                    >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#FF5B37] shadow-[0_0_10px_#FF5B37]" />
                        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-300">
                            Philippine Merchant Infrastructure
                        </span>
                    </motion.div>

                    {/* Masked line-by-line kinetic typography entrance */}
                    <h1 className="mt-7 text-[clamp(2.5rem,6.5vw,5.25rem)] font-semibold tracking-[-0.04em] leading-[1.02] text-white">
                        <span className="block overflow-hidden pb-1">
                            <motion.span
                                className="block"
                                initial={{ y: '108%', opacity: 0 }}
                                animate={{ y: '0%', opacity: 1 }}
                                transition={{ duration: 0.85, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
                            >
                                Built for merchants
                            </motion.span>
                        </span>
                        <span className="block overflow-hidden pb-2">
                            <motion.span
                                className="block text-zinc-300"
                                initial={{ y: '108%', opacity: 0 }}
                                animate={{ y: '0%', opacity: 1 }}
                                transition={{ duration: 0.85, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
                            >
                                who move fast.
                            </motion.span>
                        </span>
                    </h1>

                    <motion.p
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.7, delay: 0.56, ease: [0.22, 1, 0.36, 1] }}
                        className="mx-auto mt-6 max-w-[540px] text-[15.5px] sm:text-[17px] leading-relaxed text-zinc-400"
                    >
                        Doorstep courier pickup, verifiable barcode custody, and direct Cash on
                        Delivery remittance—engineered into one disciplined seller platform.
                    </motion.p>

                    {/* Primary + Secondary CTAs */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.7, delay: 0.68, ease: [0.22, 1, 0.36, 1] }}
                        className="mt-9 flex flex-wrap items-center justify-center gap-3"
                    >
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[13.5px] font-semibold text-zinc-950 shadow-[0_8px_32px_rgba(255,255,255,0.18)] transition hover:bg-zinc-100 active:scale-[0.98]"
                        >
                            Start selling free
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </a>
                        <button
                            type="button"
                            onClick={() => scrollToSection('portal')}
                            className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.04] px-6 py-3 text-[13.5px] font-medium text-white backdrop-blur-md transition hover:bg-white/[0.09] active:scale-[0.98]"
                        >
                            See how it flows
                            <ArrowDown className="h-3.5 w-3.5 text-zinc-400" />
                        </button>
                    </motion.div>
                </div>

                {/* Clean 3-column proof bar resting above the luminous horizon */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.8, delay: 0.84, ease: [0.22, 1, 0.36, 1] }}
                    className="relative z-10 mx-auto mt-12 mb-8 sm:mb-12 w-full max-w-[720px]"
                >
                    <div className="grid grid-cols-3 gap-4 sm:gap-8 text-center">
                        {HERO_PROOF.map((item) => (
                            <div key={item.figure}>
                                <p className="text-xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums text-white">
                                    {item.figure}
                                </p>
                                <p className="mt-1 text-[11px] sm:text-[12px] text-white/75 leading-snug">
                                    {item.caption}
                                </p>
                            </div>
                        ))}
                    </div>
                </motion.div>
            </section>

            {/* ACT II: Scroll-Scrubbed Luminous Portal & Wireframe-to-UI Reveal */}
            <HorizonPortalReveal />

            {/* ACT III: Living Interactive Product Craft (Runbook, Waterfall, Topology, Controls) */}
            <DispatchWaterfallDeck />
            <NetworkMapAndControls />

            {/* ACT IV: Crisp Architectural Daylight Canvas (Construction Blueprint & Playground) */}
            <ArchitecturalEconomics />

            {/* ACT V: Closing Obsidian Horizon Conversion Stage & Minimal Footer */}
            <section
                id="launch"
                className="relative overflow-hidden bg-[#07070A] pt-28 pb-24 px-4 sm:px-8 text-white"
            >
                <HaloHorizonCanvas
                    scrollProgress={0.18}
                    variant="closing"
                    className="absolute inset-0 z-0 opacity-90"
                />

                <div className="relative z-10 mx-auto max-w-[820px] text-center">
                    <motion.div
                        initial={{ opacity: 0, y: 24 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: '-80px' }}
                        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FF5B37]">
                            05 / Launch Your Storefront
                        </p>
                        <h2 className="mt-4 text-4xl sm:text-6xl font-semibold tracking-[-0.04em] text-white leading-[1.04]">
                            Ship your next order on BagooPH.
                        </h2>
                        <p className="mx-auto mt-5 max-w-md text-[15px] leading-relaxed text-zinc-400">
                            Create your merchant account in minutes. Zero monthly subscription,
                            doorstep pickup included from day one.
                        </p>

                        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                            <a
                                href={getDomainUrl('seller', '/register')}
                                className="group inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-[14px] font-semibold text-zinc-950 transition hover:bg-zinc-200 active:scale-[0.98]"
                            >
                                Create merchant account
                                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                            </a>
                            <a
                                href={getDomainUrl('seller', '/login')}
                                className="inline-flex items-center gap-2 rounded-full border border-white/[0.15] bg-white/[0.04] px-7 py-3.5 text-[14px] font-medium text-white backdrop-blur-md transition hover:bg-white/[0.1]"
                            >
                                Merchant sign in
                            </a>
                        </div>
                    </motion.div>

                    {/* Clean Minimal Ecosystem Footer */}
                    <footer className="mt-28 rounded-full border border-white/[0.12] bg-[#07070A]/65 backdrop-blur-md px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12px] text-zinc-300 mb-14">
                        <div className="flex items-center gap-2.5">
                            <BagooLogo className="h-5 w-5" rounded="rounded-[5px]" />
                            <span className="font-medium text-white">BagooPH Seller</span>
                            <span className="text-zinc-500">•</span>
                            <span className="text-zinc-400">© {new Date().getFullYear()} BagooPH</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-5">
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
                    </footer>
                </div>
            </section>

            {/* Floating Context Chapter Dock (appears cleanly once scrolling past opening hero) */}
            {scrolledDown && (
                <FloatingChapterDock chapters={CHAPTERS} activeId={activeChapter} />
            )}
        </div>
    );
}
