import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Check,
    ChevronRight,
    Clock,
    Play,
    RotateCcw,
    ScanLine,
    ShieldCheck,
    Truck,
    Wallet,
    X,
} from 'lucide-react';

interface RunbookStep {
    id: string;
    title: string;
    detail: string;
    meta: string;
    accent: string;
}

const RUNBOOK_STEPS: RunbookStep[] = [
    {
        id: 'verify',
        title: 'Lock buyer order & COD risk check',
        detail: 'Phone OTP & delivery address validated',
        meta: '0.4s',
        accent: '#38BDF8',
    },
    {
        id: 'waybill',
        title: 'Generate A6 thermal barcode waybill',
        detail: 'Route tariff frozen at checkout',
        meta: '1.1s',
        accent: '#F59E0B',
    },
    {
        id: 'dispatch',
        title: 'Assign nearest doorstep pickup rider',
        detail: 'MNL-South Fleet • Rider #418 claimed',
        meta: '14m',
        accent: '#FF5B37',
    },
    {
        id: 'custody',
        title: 'Physical scan & hub linehaul transfer',
        detail: 'Immutable barcode custody proof logged',
        meta: '4h 12m',
        accent: '#A78BFA',
    },
    {
        id: 'remit',
        title: 'Collect COD & settle net proceeds',
        detail: '90% credited directly to merchant wallet',
        meta: 'Instant',
        accent: '#34D399',
    },
];

interface TraceSpan {
    id: string;
    group: string;
    label: string;
    startPct: number;
    widthPct: number;
    duration: string;
    color: string;
    status: string;
    node: string;
    payload: Record<string, string>;
    output: string;
}

const TRACE_SPANS: TraceSpan[] = [
    {
        id: 'span-order',
        group: 'Storefront',
        label: 'order.checkout_verified',
        startPct: 2,
        widthPct: 16,
        duration: '0.42s',
        color: '#FF5B37',
        status: '200 Verified',
        node: 'Checkout Guard',
        payload: { order_id: 'BGO-9042', method: 'Cash on Delivery', gross_php: '₱2,890.00' },
        output: 'Address & buyer phone verified. Route tariff frozen at ₱85.00.',
    },
    {
        id: 'span-label',
        group: 'Storefront',
        label: 'waybill.render_a6',
        startPct: 14,
        widthPct: 18,
        duration: '1.10s',
        color: '#F59E0B',
        status: 'PDF Ready',
        node: 'Thermal Engine',
        payload: { format: '100x150mm A6', barcode: 'CODE-128', hub_code: 'MNL-S04' },
        output: 'Printable A6 thermal label queued for 1-click batch print.',
    },
    {
        id: 'span-pickup',
        group: 'Courier Fleet',
        label: 'rider.doorstep_scan',
        startPct: 28,
        widthPct: 26,
        duration: '18m',
        color: '#38BDF8',
        status: 'Custody Signed',
        node: 'Rider #418',
        payload: { gps_lock: '14.5547° N, 121.0244° E', proof: 'Barcode + Photo', sla: 'On Time' },
        output: 'Parcel scanned at merchant doorstep. Custody transferred cleanly.',
    },
    {
        id: 'span-hub',
        group: 'Logistics Hub',
        label: 'hub.sort_and_deliver',
        startPct: 50,
        widthPct: 30,
        duration: '6h 40m',
        color: '#A78BFA',
        status: 'Delivered',
        node: 'Laguna → QC Hub',
        payload: { handoffs: '2 Verified Scans', cod_collected: '₱2,890.00', recipient_sig: 'Confirmed' },
        output: 'Buyer received parcel and paid exact COD cash to courier.',
    },
    {
        id: 'span-payout',
        group: 'Settlement Rail',
        label: 'ledger.remit_merchant',
        startPct: 78,
        widthPct: 20,
        duration: '1.8s',
        color: '#34D399',
        status: 'Settled',
        node: 'InstaPay / Wallet',
        payload: { gross: '₱2,890.00', fee_10pct: '-₱289.00', net_payout: '₱2,601.00' },
        output: 'Net ₱2,601.00 released to merchant balance with zero hidden deductions.',
    },
];

export default function DispatchWaterfallDeck() {
    // Interactive Plan Card simulation state
    const [activeStep, setActiveStep] = useState<number>(RUNBOOK_STEPS.length);
    const [isRunning, setIsRunning] = useState<boolean>(false);

    // Interactive Trace Waterfall selected span
    const [selectedSpanId, setSelectedSpanId] = useState<string>('span-payout');
    const selectedSpan = TRACE_SPANS.find((s) => s.id === selectedSpanId) ?? null;

    useEffect(() => {
        if (!isRunning) return;
        if (activeStep >= RUNBOOK_STEPS.length) {
            setIsRunning(false);
            return;
        }
        const timer = window.setTimeout(() => {
            setActiveStep((prev) => prev + 1);
        }, 720);
        return () => window.clearTimeout(timer);
    }, [isRunning, activeStep]);

    const handleRunSimulation = () => {
        setActiveStep(0);
        setIsRunning(true);
    };

    return (
        <section id="dispatch" className="relative bg-[#07070A] py-24 sm:py-32 px-4 sm:px-8 text-white">
            <div className="mx-auto max-w-[1160px]">
                {/* Editorial section header */}
                <motion.div
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-80px' }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className="grid gap-6 md:grid-cols-12 items-end mb-14"
                >
                    <div className="md:col-span-7">
                        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FF5B37]">
                            02 / Live Execution
                        </p>
                        <h2 className="mt-3 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] text-white leading-[1.06]">
                            Watch every parcel move like clockwork.
                        </h2>
                    </div>
                    <p className="md:col-span-5 text-[15px] leading-relaxed text-zinc-400">
                        No blind handoffs or spreadsheet chasing. Every checkout triggers a verifiable
                        custody sequence—from thermal waybill to rider scan to direct peso settlement.
                    </p>
                </motion.div>

                {/* Two living interactive studio artifacts */}
                <div className="grid gap-6 lg:grid-cols-12">
                    {/* Left: Interactive Plan / Runbook Card (5 cols) */}
                    <motion.div
                        initial={{ opacity: 0, y: 28 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: '-60px' }}
                        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                        className="lg:col-span-5 flex flex-col justify-between rounded-[24px] border border-white/[0.08] bg-[#111116] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
                    >
                        <div>
                            <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                                <div className="flex items-center gap-2.5">
                                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#E00D42]/15 text-[#FF5B37] border border-[#E00D42]/30">
                                        <ScanLine className="h-3.5 w-3.5" />
                                    </span>
                                    <div>
                                        <h3 className="text-[14px] font-semibold text-white">
                                            Order #BGO-9042 Runbook
                                        </h3>
                                        <p className="text-[11px] font-mono text-zinc-500">
                                            {isRunning
                                                ? `Step ${Math.min(activeStep + 1, RUNBOOK_STEPS.length)} of ${RUNBOOK_STEPS.length}`
                                                : `Done • ${RUNBOOK_STEPS.length} verified stages`}
                                        </p>
                                    </div>
                                </div>
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] border ${
                                        isRunning
                                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                    }`}
                                >
                                    <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                            isRunning ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'
                                        }`}
                                    />
                                    {isRunning ? 'Running' : 'Settled'}
                                </span>
                            </div>

                            {/* Streaming step list */}
                            <div className="mt-4 space-y-2">
                                {RUNBOOK_STEPS.map((step, idx) => {
                                    const isDone = idx < activeStep;
                                    const isCurrent = isRunning && idx === activeStep;
                                    return (
                                        <motion.div
                                            key={step.id}
                                            animate={{
                                                opacity: isDone || isCurrent ? 1 : 0.36,
                                                x: isCurrent ? 3 : 0,
                                            }}
                                            transition={{ duration: 0.28 }}
                                            className={`flex items-start justify-between gap-3 rounded-[14px] border px-3.5 py-3 transition-colors ${
                                                isCurrent
                                                    ? 'border-white/20 bg-white/[0.06]'
                                                    : isDone
                                                      ? 'border-white/[0.06] bg-white/[0.02]'
                                                      : 'border-transparent bg-transparent'
                                            }`}
                                        >
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div
                                                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-mono"
                                                    style={{
                                                        borderColor: isDone
                                                            ? 'rgba(52,211,153,0.45)'
                                                            : isCurrent
                                                              ? step.accent
                                                              : 'rgba(255,255,255,0.14)',
                                                        backgroundColor: isDone
                                                            ? 'rgba(52,211,153,0.14)'
                                                            : 'transparent',
                                                        color: isDone
                                                            ? '#34D399'
                                                            : isCurrent
                                                              ? step.accent
                                                              : '#71717A',
                                                    }}
                                                >
                                                    {isDone ? (
                                                        <Check className="h-3 w-3" />
                                                    ) : (
                                                        <span>{idx + 1}</span>
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-[13px] font-medium text-zinc-100 leading-snug">
                                                        {step.title}
                                                    </p>
                                                    <p className="mt-0.5 text-[11px] text-zinc-500">
                                                        {step.detail}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                                                {step.meta}
                                            </span>
                                        </motion.div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Interactive bottom control bar */}
                        <div className="mt-6 flex items-center justify-between gap-3 pt-4 border-t border-white/[0.07]">
                            <div>
                                <p className="font-mono text-[15px] font-semibold tabular-nums text-white">
                                    ₱2,601.00 net
                                </p>
                                <p className="text-[11px] text-zinc-500">
                                    From ₱2,890 COD • zero listing fees
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleRunSimulation}
                                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[12px] font-semibold text-zinc-950 transition hover:bg-zinc-200 active:scale-[0.98]"
                            >
                                {isRunning ? (
                                    <>
                                        <RotateCcw className="h-3.5 w-3.5 animate-spin" />
                                        Replaying…
                                    </>
                                ) : (
                                    <>
                                        <Play className="h-3.5 w-3.5 fill-current" />
                                        Replay flow
                                    </>
                                )}
                            </button>
                        </div>
                    </motion.div>

                    {/* Right: Interactive Trace Waterfall + Telemetry Inspector (7 cols) */}
                    <motion.div
                        initial={{ opacity: 0, y: 28 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: '-60px' }}
                        transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                        className="lg:col-span-7 flex flex-col rounded-[24px] border border-white/[0.08] bg-[#111116] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)] overflow-hidden"
                    >
                        {/* Header + summary metrics */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-[14px] font-semibold text-white">
                                        Custody Trace Waterfall
                                    </h3>
                                    <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                                        Click any span
                                    </span>
                                </div>
                                <p className="mt-0.5 text-[11px] font-mono text-zinc-500">
                                    Every scan, handoff, and peso event on one timeline
                                </p>
                            </div>
                            <div className="flex items-center gap-4 font-mono text-[11px] tabular-nums">
                                <div>
                                    <span className="text-zinc-500 block text-[10px]">Scans</span>
                                    <span className="text-white font-semibold">5 / 5</span>
                                </div>
                                <div>
                                    <span className="text-zinc-500 block text-[10px]">SLA</span>
                                    <span className="text-emerald-400 font-semibold">Same-Day</span>
                                </div>
                                <div>
                                    <span className="text-zinc-500 block text-[10px]">Fee</span>
                                    <span className="text-white font-semibold">10% flat</span>
                                </div>
                            </div>
                        </div>

                        {/* Time axis header */}
                        <div className="mt-4 grid grid-cols-12 items-center text-[10px] font-mono uppercase tracking-wider text-zinc-500 pb-2">
                            <span className="col-span-4">Stage</span>
                            <div className="col-span-8 flex justify-between px-1">
                                <span>0m</span>
                                <span>15m</span>
                                <span>2h</span>
                                <span>6h</span>
                                <span>Settled</span>
                            </div>
                        </div>

                        {/* Waterfall rows */}
                        <div className="space-y-1.5">
                            {TRACE_SPANS.map((span, idx) => {
                                const isSelected = selectedSpanId === span.id;
                                return (
                                    <button
                                        key={span.id}
                                        type="button"
                                        onClick={() => setSelectedSpanId(span.id)}
                                        className={`group w-full grid grid-cols-12 items-center gap-2 rounded-[12px] px-2.5 py-2.5 text-left transition ${
                                            isSelected
                                                ? 'bg-white/[0.08] ring-1 ring-white/15'
                                                : 'hover:bg-white/[0.035]'
                                        }`}
                                    >
                                        <div className="col-span-4 min-w-0 pr-2">
                                            <p className="truncate font-mono text-[11.5px] font-medium text-zinc-200">
                                                {span.label}
                                            </p>
                                            <p className="truncate text-[10px] text-zinc-500">
                                                {span.group}
                                            </p>
                                        </div>
                                        <div className="col-span-8 relative h-6 flex items-center">
                                            {/* Faint vertical grid guides */}
                                            <div className="pointer-events-none absolute inset-0 flex justify-between opacity-20">
                                                {[0, 1, 2, 3, 4].map((tick) => (
                                                    <span key={tick} className="h-full w-px bg-zinc-600" />
                                                ))}
                                            </div>
                                            {/* Animated bar */}
                                            <motion.div
                                                initial={{ scaleX: 0, opacity: 0 }}
                                                whileInView={{ scaleX: 1, opacity: 1 }}
                                                viewport={{ once: true }}
                                                transition={{
                                                    duration: 0.65,
                                                    delay: 0.08 * idx,
                                                    ease: [0.22, 1, 0.36, 1],
                                                }}
                                                style={{
                                                    left: `${span.startPct}%`,
                                                    width: `${span.widthPct}%`,
                                                    transformOrigin: 'left center',
                                                    backgroundColor: span.color,
                                                }}
                                                className={`relative h-3.5 rounded-full transition-shadow ${
                                                    isSelected ? 'shadow-[0_0_16px_rgba(255,255,255,0.28)]' : 'opacity-80 group-hover:opacity-100'
                                                }`}
                                            />
                                            <span
                                                style={
                                                    span.startPct + span.widthPct > 84
                                                        ? { right: `${100 - span.startPct + 2}%` }
                                                        : { left: `${span.startPct + span.widthPct + 2}%` }
                                                }
                                                className="absolute font-mono text-[10px] tabular-nums text-zinc-400"
                                            >
                                                {span.duration}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Interactive Inspector Drawer (animated on span change) */}
                        <AnimatePresence mode="wait">
                            {selectedSpan && (
                                <motion.div
                                    key={selectedSpan.id}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                                    className="mt-5 rounded-[16px] border border-white/[0.08] bg-[#0A0A0F] p-4"
                                >
                                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="h-2.5 w-2.5 rounded-full"
                                                style={{ backgroundColor: selectedSpan.color }}
                                            />
                                            <span className="font-mono text-[12px] font-semibold text-white">
                                                {selectedSpan.label}
                                            </span>
                                            <span className="text-[11px] text-zinc-500">
                                                • {selectedSpan.node}
                                            </span>
                                        </div>
                                        <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] text-zinc-200">
                                            {selectedSpan.status}
                                        </span>
                                    </div>

                                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        {Object.entries(selectedSpan.payload).map(([k, v]) => (
                                            <div
                                                key={k}
                                                className="rounded-[10px] border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                                            >
                                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                                    {k.replace(/_/g, ' ')}
                                                </p>
                                                <p className="mt-0.5 font-mono text-[12px] font-medium text-zinc-100 tabular-nums">
                                                    {v}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    <p className="mt-3 text-[12.5px] text-zinc-400 flex items-center gap-2">
                                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#FF5B37]" />
                                        <span>{selectedSpan.output}</span>
                                    </p>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
