import React, { useRef } from 'react';
import { motion, useScroll, useTransform, useSpring } from 'framer-motion';
import { ArrowUpRight, CheckCircle2, PackageCheck, ScanBarcode, Truck } from 'lucide-react';

const LIVE_QUEUE = [
    { id: 'ORD-9042', item: 'Canvas Weekender Duffel', dest: 'Quezon City', method: 'COD', amount: '₱2,890', status: 'Rider Scanned' },
    { id: 'ORD-9041', item: 'Pour-Over Kettle Matte', dest: 'Cebu City', method: 'GCash', amount: '₱1,640', status: 'Label Printed' },
    { id: 'ORD-9039', item: 'Linen Overshirt — Sand', dest: 'Makati', method: 'COD', amount: '₱1,250', status: 'Out for Delivery' },
    { id: 'ORD-9036', item: 'Cold Brew Concentrate 6x', dest: 'Davao', method: 'Card', amount: '₱980', status: 'Settled' },
];

export default function HorizonPortalReveal() {
    const trackRef = useRef<HTMLDivElement | null>(null);
    const { scrollYProgress } = useScroll({
        target: trackRef,
        offset: ['start end', 'end start'],
    });

    const smoothProgress = useSpring(scrollYProgress, {
        stiffness: 110,
        damping: 26,
        mass: 0.4,
    });

    // Luminous scanner arc rises from bottom to top across the stage
    const waveY = useTransform(smoothProgress, [0.12, 0.58], ['92%', '-18%']);
    const waveOpacity = useTransform(smoothProgress, [0.08, 0.24, 0.52, 0.68], [0, 1, 1, 0]);

    // Vector wireframe draws first as the wave approaches
    const wireframePathLength = useTransform(smoothProgress, [0.14, 0.42], [0, 1]);
    const wireframeOpacity = useTransform(smoothProgress, [0.12, 0.26, 0.48, 0.62], [0, 0.95, 0.65, 0]);

    // Real illuminated merchant console materializes right behind the passing beam
    const uiOpacity = useTransform(smoothProgress, [0.34, 0.56], [0, 1]);
    const uiClip = useTransform(smoothProgress, [0.32, 0.58], ['inset(100% 0% 0% 0%)', 'inset(0% 0% 0% 0%)']);
    const uiScale = useTransform(smoothProgress, [0.22, 0.58, 0.88], [0.92, 1, 0.985]);
    const uiRotateX = useTransform(smoothProgress, [0.2, 0.55], [10, 0]);

    // Section caption shifts cleanly
    const captionOpacity = useTransform(smoothProgress, [0.15, 0.3, 0.8, 0.92], [0, 1, 1, 0.2]);

    return (
        <section
            id="portal"
            ref={trackRef}
            className="relative h-[220vh] bg-[#07070A] text-white"
        >
            <div className="sticky top-0 flex h-screen w-full flex-col items-center justify-center overflow-hidden px-4 sm:px-8">
                {/* Ambient subtle radial glow */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                        background:
                            'radial-gradient(ellipse 65% 42% at 50% 52%, rgba(224,13,66,0.14) 0%, rgba(7,7,10,0) 72%)',
                    }}
                />

                {/* Top stage caption */}
                <motion.div
                    style={{ opacity: captionOpacity }}
                    className="relative z-20 mb-6 text-center max-w-2xl"
                >
                    <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-400">
                        01 / Command Surface
                    </p>
                    <h2 className="mt-2.5 text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
                        From blueprint to live dispatch in one sweep.
                    </h2>
                </motion.div>

                {/* Central stage container */}
                <div className="relative z-10 w-full max-w-[1040px]" style={{ perspective: '1400px' }}>
                    <motion.div
                        style={{ scale: uiScale, rotateX: uiRotateX }}
                        className="relative w-full aspect-[16/10] sm:aspect-[16/9.4] rounded-[24px] overflow-hidden border border-white/[0.08] bg-[#0C0C11] shadow-[0_32px_120px_rgba(0,0,0,0.85)]"
                    >
                        {/* Layer 1: Precision Vector Wireframe (draws on scroll) */}
                        <motion.svg
                            style={{ opacity: wireframeOpacity }}
                            viewBox="0 0 1040 600"
                            fill="none"
                            className="absolute inset-0 h-full w-full pointer-events-none z-10"
                        >
                            {/* Outer console frame */}
                            <motion.rect
                                x="24"
                                y="24"
                                width="992"
                                height="552"
                                rx="16"
                                stroke="rgba(255,255,255,0.28)"
                                strokeWidth="1"
                                style={{ pathLength: wireframePathLength }}
                            />
                            {/* Sidebar rail */}
                            <motion.line
                                x1="210"
                                y1="24"
                                x2="210"
                                y2="576"
                                stroke="rgba(255,255,255,0.18)"
                                strokeWidth="1"
                                style={{ pathLength: wireframePathLength }}
                            />
                            {/* Top header bar */}
                            <motion.line
                                x1="210"
                                y1="88"
                                x2="1016"
                                y2="88"
                                stroke="rgba(255,255,255,0.18)"
                                strokeWidth="1"
                                style={{ pathLength: wireframePathLength }}
                            />
                            {/* 3 KPI metric boxes */}
                            {[238, 496, 754].map((xPos, idx) => (
                                <motion.rect
                                    key={idx}
                                    x={xPos}
                                    y="112"
                                    width="238"
                                    height="112"
                                    rx="12"
                                    stroke="rgba(255,107,87,0.45)"
                                    strokeWidth="1"
                                    strokeDasharray="4 4"
                                    style={{ pathLength: wireframePathLength }}
                                />
                            ))}
                            {/* Live order queue container */}
                            <motion.rect
                                x="238"
                                y="248"
                                width="754"
                                height="304"
                                rx="14"
                                stroke="rgba(255,255,255,0.24)"
                                strokeWidth="1"
                                style={{ pathLength: wireframePathLength }}
                            />
                            {/* Queue row hairlines */}
                            {[316, 376, 436, 496].map((yPos, idx) => (
                                <motion.line
                                    key={idx}
                                    x1="262"
                                    y1={yPos}
                                    x2="968"
                                    y2={yPos}
                                    stroke="rgba(255,255,255,0.14)"
                                    strokeWidth="1"
                                    style={{ pathLength: wireframePathLength }}
                                />
                            ))}
                            {/* Blueprint crosshairs */}
                            <motion.path
                                d="M44 64 H176 M44 126 H150 M44 166 H162 M44 206 H138 M44 246 H168"
                                stroke="rgba(255,255,255,0.22)"
                                strokeWidth="1.2"
                                strokeLinecap="round"
                                style={{ pathLength: wireframePathLength }}
                            />
                        </motion.svg>

                        {/* Layer 2: Illuminated Live Merchant Console (unmasks behind wave) */}
                        <motion.div
                            style={{ opacity: uiOpacity, clipPath: uiClip }}
                            className="absolute inset-0 z-20 flex bg-[#0C0C11] text-zinc-100"
                        >
                            {/* Left rail */}
                            <aside className="hidden md:flex w-[206px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#0A0A0E] p-5">
                                <div>
                                    <div className="flex items-center gap-2.5 pb-5 border-b border-white/[0.06]">
                                        <span className="h-2.5 w-2.5 rounded-full bg-[#E00D42] shadow-[0_0_12px_#E00D42]" />
                                        <span className="text-[13px] font-semibold tracking-tight text-white">
                                            Kubo Goods PH
                                        </span>
                                    </div>
                                    <nav className="mt-5 space-y-1 text-[12px]">
                                        {[
                                            { label: 'Live Operations', active: true },
                                            { label: 'Dispatch Queue', active: false },
                                            { label: 'A6 Waybills', active: false },
                                            { label: 'COD Ledger', active: false },
                                            { label: 'Catalog SKUs', active: false },
                                        ].map((nav) => (
                                            <div
                                                key={nav.label}
                                                className={`flex items-center justify-between rounded-[10px] px-3 py-2 ${
                                                    nav.active
                                                        ? 'bg-white/[0.08] text-white font-medium'
                                                        : 'text-zinc-500'
                                                }`}
                                            >
                                                <span>{nav.label}</span>
                                                {nav.active && (
                                                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF5B37]" />
                                                )}
                                            </div>
                                        ))}
                                    </nav>
                                </div>

                                <div className="rounded-[12px] border border-white/[0.07] bg-white/[0.02] p-3">
                                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                                        <span>Hub SLA</span>
                                        <span className="text-emerald-400">99.4%</span>
                                    </div>
                                    <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                                        <div className="h-full w-[94%] rounded-full bg-gradient-to-r from-[#E00D42] to-[#FF5B37]" />
                                    </div>
                                </div>
                            </aside>

                            {/* Main workspace */}
                            <div className="flex-1 flex flex-col min-w-0 p-4 sm:p-6">
                                {/* Top header */}
                                <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.07]">
                                    <div>
                                        <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-500">
                                            MNL-SOUTH DISPATCH • LIVE
                                        </p>
                                        <h3 className="text-base sm:text-lg font-semibold text-white">
                                            Today&apos;s Fulfillment Pulse
                                        </h3>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                            4 riders en route
                                        </span>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-zinc-950">
                                            Batch Print A6
                                            <ArrowUpRight className="h-3 w-3" />
                                        </span>
                                    </div>
                                </div>

                                {/* 3 Telemetry KPI Cards */}
                                <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3.5">
                                    <div className="rounded-[14px] border border-white/[0.07] bg-white/[0.025] p-3 sm:p-4">
                                        <p className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                                            Net Take-Home
                                        </p>
                                        <p className="mt-1.5 text-lg sm:text-2xl font-semibold tabular-nums tracking-tight text-white">
                                            ₱48,960
                                        </p>
                                        <p className="mt-1 text-[11px] text-emerald-400 font-mono">
                                            90% kept • 0 hidden fees
                                        </p>
                                    </div>
                                    <div className="rounded-[14px] border border-white/[0.07] bg-white/[0.025] p-3 sm:p-4">
                                        <p className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                                            Active Parcels
                                        </p>
                                        <p className="mt-1.5 text-lg sm:text-2xl font-semibold tabular-nums tracking-tight text-white">
                                            34
                                        </p>
                                        <p className="mt-1 text-[11px] text-zinc-400 font-mono">
                                            Avg pickup 18 min
                                        </p>
                                    </div>
                                    <div className="rounded-[14px] border border-white/[0.07] bg-white/[0.025] p-3 sm:p-4">
                                        <p className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                                            COD Settled
                                        </p>
                                        <p className="mt-1.5 text-lg sm:text-2xl font-semibold tabular-nums tracking-tight text-white">
                                            ₱31,420
                                        </p>
                                        <p className="mt-1 text-[11px] text-[#FF7A59] font-mono">
                                            Direct InstaPay rail
                                        </p>
                                    </div>
                                </div>

                                {/* Live order table */}
                                <div className="mt-4 flex-1 rounded-[16px] border border-white/[0.07] bg-[#09090D] p-3 sm:p-4 overflow-hidden">
                                    <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500 pb-2.5 border-b border-white/[0.06]">
                                        <span>Recent Custody Stream</span>
                                        <span>Route / Payout</span>
                                    </div>
                                    <div className="divide-y divide-white/[0.05]">
                                        {LIVE_QUEUE.map((row) => (
                                            <div
                                                key={row.id}
                                                className="flex items-center justify-between gap-3 py-2.5 sm:py-3 text-[12px] sm:text-[13px]"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <span className="hidden sm:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-white/[0.08] bg-white/[0.03] text-zinc-300">
                                                        {row.status === 'Settled' ? (
                                                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                                        ) : row.status === 'Rider Scanned' ? (
                                                            <ScanBarcode className="h-3.5 w-3.5 text-[#FF5B37]" />
                                                        ) : row.status === 'Out for Delivery' ? (
                                                            <Truck className="h-3.5 w-3.5 text-sky-400" />
                                                        ) : (
                                                            <PackageCheck className="h-3.5 w-3.5 text-zinc-300" />
                                                        )}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="truncate font-medium text-zinc-100">
                                                            {row.item}
                                                        </p>
                                                        <p className="text-[11px] font-mono text-zinc-500">
                                                            {row.id} • {row.dest}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3 shrink-0">
                                                    <span className="hidden sm:inline-block rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-zinc-300">
                                                        {row.status}
                                                    </span>
                                                    <span className="font-mono font-medium tabular-nums text-white">
                                                        {row.amount}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </motion.div>

                        {/* Layer 3: Rising Luminous Horizon Beam (sweeps over the frame) */}
                        <motion.div
                            style={{ top: waveY, opacity: waveOpacity }}
                            aria-hidden="true"
                            className="pointer-events-none absolute -left-[12%] -right-[12%] z-30 h-28"
                        >
                            <div
                                className="h-full w-full"
                                style={{
                                    background:
                                        'radial-gradient(ellipse 50% 42% at 50% 50%, rgba(255,240,232,0.95) 0%, rgba(255,91,55,0.68) 28%, rgba(224,13,66,0.28) 56%, rgba(7,7,10,0) 78%)',
                                    filter: 'blur(8px)',
                                }}
                            />
                            <div className="absolute left-[10%] right-[10%] top-1/2 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-[#FFEFE6] to-transparent shadow-[0_0_24px_4px_rgba(255,91,55,0.85)]" />
                        </motion.div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
