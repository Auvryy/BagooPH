import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';

type SurfaceTheme = 'paper' | 'warm' | 'obsidian';
type PaymentMix = 'cod' | 'balanced' | 'prepaid';

const MIX_LABELS: Record<PaymentMix, { label: string; codRatio: number; note: string }> = {
    cod: { label: 'COD Heavy (80%)', codRatio: 0.8, note: 'Doorstep cash collection + verified rider remittance' },
    balanced: { label: 'Balanced (50/50)', codRatio: 0.5, note: 'Split across Cash on Delivery, GCash, and Cards' },
    prepaid: { label: 'Prepaid (85%)', codRatio: 0.15, note: 'Instant digital settlement via GCash & InstaPay' },
};

function formatPeso(amount: number): string {
    return '₱' + Math.round(amount).toLocaleString('en-PH');
}

export default function ArchitecturalEconomics() {
    // Construction diagram layer toggles (inspired by Settle's Geometry / Grid / Clearspace)
    const [showGeometry, setShowGeometry] = useState(true);
    const [showGrid, setShowGrid] = useState(true);
    const [showSplit, setShowSplit] = useState(true);

    // Interactive Earnings Playground state
    const [unitPrice, setUnitPrice] = useState(1450);
    const [monthlyOrders, setMonthlyOrders] = useState(140);
    const [mix, setMix] = useState<PaymentMix>('balanced');
    const [surface, setSurface] = useState<SurfaceTheme>('paper');

    const financials = useMemo(() => {
        const gross = unitPrice * monthlyOrders;
        const platformFee = gross * 0.1;
        const netTakeHome = gross - platformFee;
        const codVolume = netTakeHome * MIX_LABELS[mix].codRatio;
        const digitalVolume = netTakeHome - codVolume;
        return { gross, platformFee, netTakeHome, codVolume, digitalVolume };
    }, [unitPrice, monthlyOrders, mix]);

    const surfaceStyles: Record<SurfaceTheme, { bg: string; text: string; muted: string; border: string; barBg: string }> = {
        paper: {
            bg: 'bg-white',
            text: 'text-[#111216]',
            muted: 'text-zinc-500',
            border: 'border-[#E5E5EA]',
            barBg: 'bg-zinc-100',
        },
        warm: {
            bg: 'bg-[#FFF5F2]',
            text: 'text-[#1C1412]',
            muted: 'text-[#7D5E56]',
            border: 'border-[#F3D8CF]',
            barBg: 'bg-[#F7E3DC]',
        },
        obsidian: {
            bg: 'bg-[#101014]',
            text: 'text-white',
            muted: 'text-zinc-400',
            border: 'border-white/[0.1]',
            barBg: 'bg-white/[0.08]',
        },
    };

    const currentSurface = surfaceStyles[surface];

    return (
        <section
            id="economics"
            className="relative bg-[#F3F3F6] text-[#111216] py-24 sm:py-32 px-4 sm:px-8 border-t border-black/[0.06]"
        >
            <div className="mx-auto max-w-[1160px] space-y-16 sm:space-y-24">
                {/* Part 1: Architectural Construction Schematic */}
                <div>
                    {/* Editorial two-column header */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: '-80px' }}
                        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                        className="grid gap-6 md:grid-cols-12 items-start mb-8"
                    >
                        <div className="md:col-span-6">
                            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E00D42]">
                                03 / Architecture of Earnings
                            </p>
                            <h2 className="mt-2.5 text-3xl sm:text-5xl font-semibold tracking-[-0.035em] text-[#111216] leading-[1.06]">
                                Construction
                            </h2>
                        </div>
                        <p className="md:col-span-6 text-[15px] leading-relaxed text-zinc-600 md:pt-5 max-w-lg">
                            Every transaction follows one transparent geometric rule: ninety percent stays
                            with the merchant, ten percent funds the marketplace, rider routing, and
                            remittance rails. Toggle the layers below to inspect the structure.
                        </p>
                    </motion.div>

                    {/* Toggle pills */}
                    <div className="flex flex-wrap items-center gap-2 mb-5">
                        {[
                            { label: 'Geometry', active: showGeometry, toggle: () => setShowGeometry((v) => !v) },
                            { label: 'Grid', active: showGrid, toggle: () => setShowGrid((v) => !v) },
                            { label: 'Payout Rail', active: showSplit, toggle: () => setShowSplit((v) => !v) },
                        ].map((btn) => (
                            <button
                                key={btn.label}
                                type="button"
                                onClick={btn.toggle}
                                className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-all ${
                                    btn.active
                                        ? 'bg-[#111216] text-white shadow-sm'
                                        : 'bg-white text-zinc-600 border border-[#E2E2E8] hover:text-[#111216]'
                                }`}
                            >
                                {btn.label}
                            </button>
                        ))}
                    </div>

                    {/* Sculptural White Canvas with Animated Geometric Blueprint */}
                    <motion.div
                        initial={{ opacity: 0, y: 24 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: '-60px' }}
                        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                        className="relative overflow-hidden rounded-[28px] border border-[#E4E4EA] bg-white p-6 sm:p-12 shadow-[0_12px_40px_rgba(17,18,22,0.04)]"
                    >
                        <div className="relative mx-auto max-w-[820px] aspect-[16/7.2] flex items-center justify-center">
                            <svg
                                viewBox="0 0 820 360"
                                fill="none"
                                className="h-full w-full overflow-visible"
                            >
                                {/* Layer: Coordinate Grid */}
                                {showGrid && (
                                    <g opacity="0.55">
                                        {Array.from({ length: 21 }).map((_, i) => (
                                            <line
                                                key={`v-${i}`}
                                                x1={20 + i * 39}
                                                y1="20"
                                                x2={20 + i * 39}
                                                y2="340"
                                                stroke="#E4E4EA"
                                                strokeWidth="1"
                                            />
                                        ))}
                                        {Array.from({ length: 9 }).map((_, i) => (
                                            <line
                                                key={`h-${i}`}
                                                x1="20"
                                                y1={20 + i * 40}
                                                x2="800"
                                                y2={20 + i * 40}
                                                stroke="#E4E4EA"
                                                strokeWidth="1"
                                            />
                                        ))}
                                    </g>
                                )}

                                {/* Layer: Payout Split Fill */}
                                {showSplit && (
                                    <motion.g
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        transition={{ duration: 0.45 }}
                                    >
                                        {/* 90% Merchant Circle */}
                                        <circle
                                            cx="310"
                                            cy="180"
                                            r="112"
                                            fill="rgba(224, 13, 66, 0.06)"
                                        />
                                        {/* 10% Platform Orbit Circle */}
                                        <circle
                                            cx="545"
                                            cy="180"
                                            r="52"
                                            fill="rgba(17, 18, 22, 0.05)"
                                        />
                                    </motion.g>
                                )}

                                {/* Layer: Animated Vector Geometry */}
                                {showGeometry && (
                                    <g>
                                        {/* Center datum axis */}
                                        <motion.line
                                            x1="70"
                                            y1="180"
                                            x2="750"
                                            y2="180"
                                            stroke="#A1A1AA"
                                            strokeWidth="1"
                                            strokeDasharray="4 4"
                                            initial={{ pathLength: 0 }}
                                            whileInView={{ pathLength: 1 }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 0.8 }}
                                        />
                                        {/* Merchant 90% Primary Circle */}
                                        <motion.circle
                                            cx="310"
                                            cy="180"
                                            r="112"
                                            stroke="#E00D42"
                                            strokeWidth="1.75"
                                            initial={{ pathLength: 0 }}
                                            whileInView={{ pathLength: 1 }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
                                        />
                                        {/* Platform 10% Secondary Circle */}
                                        <motion.circle
                                            cx="545"
                                            cy="180"
                                            r="52"
                                            stroke="#111216"
                                            strokeWidth="1.75"
                                            initial={{ pathLength: 0 }}
                                            whileInView={{ pathLength: 1 }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 0.9, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                        />
                                        {/* Connecting tangent rail */}
                                        <motion.line
                                            x1="422"
                                            y1="180"
                                            x2="493"
                                            y2="180"
                                            stroke="#E00D42"
                                            strokeWidth="2"
                                            initial={{ pathLength: 0 }}
                                            whileInView={{ pathLength: 1 }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 0.5, delay: 0.45 }}
                                        />
                                        {/* Dimension calipers */}
                                        <line x1="198" y1="316" x2="422" y2="316" stroke="#71717A" strokeWidth="1" />
                                        <line x1="198" y1="310" x2="198" y2="322" stroke="#71717A" strokeWidth="1" />
                                        <line x1="422" y1="310" x2="422" y2="322" stroke="#71717A" strokeWidth="1" />

                                        <line x1="493" y1="316" x2="597" y2="316" stroke="#71717A" strokeWidth="1" />
                                        <line x1="493" y1="310" x2="493" y2="322" stroke="#71717A" strokeWidth="1" />
                                        <line x1="597" y1="310" x2="597" y2="322" stroke="#71717A" strokeWidth="1" />

                                        {/* Center anchor dots */}
                                        <circle cx="310" cy="180" r="3.5" fill="#E00D42" />
                                        <circle cx="545" cy="180" r="3.5" fill="#111216" />
                                    </g>
                                )}

                                {/* Labels */}
                                <text
                                    x="310"
                                    y="160"
                                    textAnchor="middle"
                                    fill="#111216"
                                    fontSize="36"
                                    fontWeight="700"
                                    letterSpacing="-0.03em"
                                >
                                    90%
                                </text>
                                <text
                                    x="310"
                                    y="210"
                                    textAnchor="middle"
                                    fill="#71717A"
                                    fontSize="12"
                                    fontFamily="monospace"
                                >
                                    MERCHANT NET
                                </text>

                                <text
                                    x="545"
                                    y="168"
                                    textAnchor="middle"
                                    fill="#111216"
                                    fontSize="19"
                                    fontWeight="700"
                                >
                                    10%
                                </text>
                                <text
                                    x="545"
                                    y="202"
                                    textAnchor="middle"
                                    fill="#71717A"
                                    fontSize="10"
                                    fontFamily="monospace"
                                >
                                    FLAT FEE
                                </text>

                                <text
                                    x="310"
                                    y="338"
                                    textAnchor="middle"
                                    fill="#52525B"
                                    fontSize="11"
                                    fontFamily="monospace"
                                >
                                    direct_settlement = 0.90 × gross
                                </text>
                                <text
                                    x="545"
                                    y="338"
                                    textAnchor="middle"
                                    fill="#52525B"
                                    fontSize="11"
                                    fontFamily="monospace"
                                >
                                    fee = 0.10
                                </text>
                            </svg>
                        </div>
                    </motion.div>
                </div>

                {/* Part 2: Interactive Settlement Playground (inspired by Settle Playground) */}
                <div>
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: '-80px' }}
                        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                        className="grid gap-6 md:grid-cols-12 items-start mb-8"
                    >
                        <div className="md:col-span-6">
                            <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.035em] text-[#111216] leading-[1.06]">
                                Playground
                            </h2>
                        </div>
                        <p className="md:col-span-6 text-[15px] leading-relaxed text-zinc-600 md:pt-2 max-w-lg">
                            Model your own store numbers. Adjust average order value, monthly volume,
                            and COD mix to preview your exact net payout—no listing fees, no surprise
                            ad-tax deductions.
                        </p>
                    </motion.div>

                    <div className="grid gap-6 lg:grid-cols-12 items-stretch">
                        {/* Left: Live Sculptural Ledger Canvas (8 cols) */}
                        <div
                            className={`lg:col-span-8 flex flex-col justify-between rounded-[28px] border p-7 sm:p-10 transition-colors duration-300 shadow-[0_12px_40px_rgba(17,18,22,0.04)] ${currentSurface.bg} ${currentSurface.border} ${currentSurface.text}`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className={`font-mono text-[11px] uppercase tracking-[0.2em] ${currentSurface.muted}`}>
                                    Monthly Merchant Ledger
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E00D42]/10 px-3 py-1 font-mono text-[11px] font-medium text-[#E00D42]">
                                    10% Flat Commission
                                </span>
                            </div>

                            <div className="my-10">
                                <p className={`text-[13px] font-medium ${currentSurface.muted}`}>
                                    Estimated Net Take-Home / Month
                                </p>
                                <motion.p
                                    key={financials.netTakeHome}
                                    initial={{ opacity: 0.65, y: 4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.2 }}
                                    className="mt-2 text-4xl sm:text-6xl font-semibold tracking-[-0.04em] tabular-nums"
                                >
                                    {formatPeso(financials.netTakeHome)}
                                </motion.p>
                                <p className={`mt-2 text-[13px] ${currentSurface.muted}`}>
                                    {MIX_LABELS[mix].note}
                                </p>
                            </div>

                            {/* Animated proportion bar */}
                            <div>
                                <div className={`h-3 w-full rounded-full overflow-hidden flex ${currentSurface.barBg}`}>
                                    <motion.div
                                        layout
                                        className="h-full bg-[#E00D42]"
                                        style={{ width: '90%' }}
                                    />
                                    <motion.div
                                        layout
                                        className="h-full bg-zinc-400/60"
                                        style={{ width: '10%' }}
                                    />
                                </div>

                                <div className="mt-6 grid grid-cols-3 gap-4 pt-5 border-t border-current/10">
                                    <div>
                                        <p className={`font-mono text-[10.5px] uppercase tracking-wider ${currentSurface.muted}`}>
                                            Gross Sales
                                        </p>
                                        <p className="mt-1 font-mono text-[15px] sm:text-[17px] font-semibold tabular-nums">
                                            {formatPeso(financials.gross)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className={`font-mono text-[10.5px] uppercase tracking-wider ${currentSurface.muted}`}>
                                            COD Remitted
                                        </p>
                                        <p className="mt-1 font-mono text-[15px] sm:text-[17px] font-semibold tabular-nums">
                                            {formatPeso(financials.codVolume)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className={`font-mono text-[10.5px] uppercase tracking-wider ${currentSurface.muted}`}>
                                            Platform (10%)
                                        </p>
                                        <p className="mt-1 font-mono text-[15px] sm:text-[17px] font-semibold tabular-nums">
                                            {formatPeso(financials.platformFee)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right: Precision Control Panel (4 cols) */}
                        <div className="lg:col-span-4 flex flex-col justify-between rounded-[28px] border border-[#E4E4EA] bg-white p-6 sm:p-7 shadow-[0_12px_40px_rgba(17,18,22,0.04)]">
                            <div className="space-y-6">
                                {/* Surface swatch switcher (Settle nod) */}
                                <div>
                                    <p className="text-[12px] font-medium text-zinc-500 mb-2.5">
                                        Canvas Surface
                                    </p>
                                    <div className="flex items-center gap-2.5">
                                        {(
                                            [
                                                { id: 'paper', color: '#FFFFFF', label: 'Paper' },
                                                { id: 'warm', color: '#FFEAE3', label: 'Warm' },
                                                { id: 'obsidian', color: '#101014', label: 'Obsidian' },
                                            ] as { id: SurfaceTheme; color: string; label: string }[]
                                        ).map((swatch) => (
                                            <button
                                                key={swatch.id}
                                                type="button"
                                                onClick={() => setSurface(swatch.id)}
                                                aria-label={`Switch canvas to ${swatch.label}`}
                                                className={`h-8 w-8 rounded-[10px] border transition-transform ${
                                                    surface === swatch.id
                                                        ? 'scale-105 ring-2 ring-[#E00D42] ring-offset-2 border-zinc-300'
                                                        : 'border-zinc-200 hover:scale-105'
                                                }`}
                                                style={{ backgroundColor: swatch.color }}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Payment mix segmented pills */}
                                <div>
                                    <p className="text-[12px] font-medium text-zinc-500 mb-2.5">
                                        Payment Mix
                                    </p>
                                    <div className="grid grid-cols-3 gap-1.5 rounded-[12px] bg-[#F3F3F6] p-1">
                                        {(['cod', 'balanced', 'prepaid'] as PaymentMix[]).map((m) => (
                                            <button
                                                key={m}
                                                type="button"
                                                onClick={() => setMix(m)}
                                                className={`rounded-[9px] py-1.5 text-[11.5px] font-medium transition ${
                                                    mix === m
                                                        ? 'bg-white text-[#111216] shadow-sm'
                                                        : 'text-zinc-500 hover:text-zinc-800'
                                                }`}
                                            >
                                                {m === 'cod' ? 'COD' : m === 'balanced' ? 'Split' : 'Prepaid'}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Slider 1: Unit Price */}
                                <div>
                                    <div className="flex items-center justify-between text-[12px] mb-2">
                                        <span className="font-medium text-zinc-500">Avg Order Value</span>
                                        <span className="font-mono font-semibold text-[#111216] tabular-nums">
                                            {formatPeso(unitPrice)}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min={250}
                                        max={5000}
                                        step={50}
                                        value={unitPrice}
                                        onChange={(e) => setUnitPrice(Number(e.target.value))}
                                        className="w-full accent-[#E00D42] cursor-pointer"
                                    />
                                </div>

                                {/* Slider 2: Monthly Orders */}
                                <div>
                                    <div className="flex items-center justify-between text-[12px] mb-2">
                                        <span className="font-medium text-zinc-500">Orders / Month</span>
                                        <span className="font-mono font-semibold text-[#111216] tabular-nums">
                                            {monthlyOrders.toLocaleString()}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min={20}
                                        max={600}
                                        step={10}
                                        value={monthlyOrders}
                                        onChange={(e) => setMonthlyOrders(Number(e.target.value))}
                                        className="w-full accent-[#E00D42] cursor-pointer"
                                    />
                                </div>
                            </div>

                            <div className="mt-6 pt-4 border-t border-[#ECECF0] flex items-center justify-between text-[11.5px] font-mono text-zinc-500">
                                <span>Listing &amp; Monthly Fees</span>
                                <span className="font-semibold text-[#111216]">₱0.00</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
