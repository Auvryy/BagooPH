import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Building2,
    ChevronDown,
    CreditCard,
    Package,
    Shield,
    Smartphone,
    Store,
    Truck,
    Zap,
} from 'lucide-react';

type NodeId = 'store' | 'dispatch' | 'custody' | 'escrow' | 'buyer' | 'riders' | 'bank';

interface GraphNode {
    id: NodeId;
    col: 'lead' | 'core' | 'edge';
    title: string;
    role: string;
    metric: string;
    summary: string;
    connected: NodeId[];
    accent: string;
}

const NODES: Record<NodeId, GraphNode> = {
    store: {
        id: 'store',
        col: 'lead',
        title: 'Your Storefront',
        role: 'Merchant Hub',
        metric: '1-click A6 print',
        summary: 'Accept orders, print thermal waybills, and monitor every peso in one unified seller console.',
        connected: ['dispatch', 'custody', 'escrow'],
        accent: '#FF5B37',
    },
    dispatch: {
        id: 'dispatch',
        col: 'core',
        title: 'Dispatch Engine',
        role: 'Auto-Routing',
        metric: '18m avg pickup',
        summary: 'Matches ready parcels to the closest verified BagooPH rider automatically—no manual booking.',
        connected: ['store', 'riders'],
        accent: '#38BDF8',
    },
    custody: {
        id: 'custody',
        col: 'core',
        title: 'Custody Ledger',
        role: 'Scan Proof',
        metric: '100% scanned',
        summary: 'Every handoff from doorstep to hub to buyer requires a live barcode scan with GPS timestamp.',
        connected: ['store', 'riders', 'buyer'],
        accent: '#A78BFA',
    },
    escrow: {
        id: 'escrow',
        col: 'core',
        title: 'COD Settlement',
        role: 'Payout Rail',
        metric: '90% net kept',
        summary: 'Tracks cash collected by riders and releases net proceeds cleanly after delivery confirmation.',
        connected: ['store', 'bank'],
        accent: '#34D399',
    },
    buyer: {
        id: 'buyer',
        col: 'edge',
        title: 'Buyer Mobile App',
        role: 'Live Tracking',
        metric: 'Real-time ETA',
        summary: 'Buyers follow every scan live, reducing failed COD deliveries and support pings.',
        connected: ['custody'],
        accent: '#F472B6',
    },
    riders: {
        id: 'riders',
        col: 'edge',
        title: 'Rider Fleet',
        role: 'Doorstep Pickup',
        metric: 'Nationwide',
        summary: 'Verified riders pick up straight from your workshop, studio, or stockroom.',
        connected: ['dispatch', 'custody'],
        accent: '#38BDF8',
    },
    bank: {
        id: 'bank',
        col: 'edge',
        title: 'GCash & Banks',
        role: 'Direct Payout',
        metric: 'InstaPay / PESONet',
        summary: 'Withdraw settled earnings directly to your Philippine bank account or e-wallet.',
        connected: ['escrow'],
        accent: '#34D399',
    },
};

interface AutomationRule {
    id: string;
    name: string;
    subtitle: string;
    enabled: boolean;
    details: string[];
}

const INITIAL_RULES: AutomationRule[] = [
    {
        id: 'cod-shield',
        name: 'COD Verification Shield',
        subtitle: 'Filters high-risk repeat returners before dispatch',
        enabled: true,
        details: ['OTP phone check on first-time COD orders', 'Flags incomplete barangay/street addresses automatically'],
    },
    {
        id: 'batch-waybill',
        name: 'Auto-Batch A6 Waybills',
        subtitle: 'Groups morning orders into one thermal print sheet',
        enabled: true,
        details: ['100×150mm standard thermal layout', 'Freezes courier tariff at checkout timestamp'],
    },
    {
        id: 'auto-pickup',
        name: 'Doorstep Rider Auto-Call',
        subtitle: 'Dispatches pickup rider as soon as 3+ parcels are packed',
        enabled: true,
        details: ['24-hour stall escalation guarantee', 'Live rider ETA inside Seller Centre'],
    },
    {
        id: 'stock-guard',
        name: 'Low-Stock Auto-Pause',
        subtitle: 'Prevents overselling during flash drops',
        enabled: false,
        details: ['Holds checkout when SKU hits threshold', 'Sends instant restock alert to merchant dashboard'],
    },
];

export default function NetworkMapAndControls() {
    const [selectedNode, setSelectedNode] = useState<NodeId>('store');
    const [rules, setRules] = useState<AutomationRule[]>(INITIAL_RULES);
    const [expandedRule, setExpandedRule] = useState<string | null>('cod-shield');

    const active = NODES[selectedNode];
    const isHighlighted = (id: NodeId) => id === selectedNode || active.connected.includes(id);

    const isEdgeActive = (from: NodeId, to: NodeId) => {
        if (selectedNode === from && NODES[from].connected.includes(to)) return true;
        if (selectedNode === to && NODES[to].connected.includes(from)) return true;
        return false;
    };

    const toggleRule = (id: string) => {
        setRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
    };

    const enabledCount = rules.filter((r) => r.enabled).length;

    return (
        <section id="network" className="relative bg-[#07070A] pb-28 sm:pb-36 px-4 sm:px-8 text-white">
            <div className="mx-auto max-w-[1160px] grid gap-6 lg:grid-cols-12">
                {/* Left: Interactive Commerce Topology Map (7 cols) */}
                <motion.div
                    initial={{ opacity: 0, y: 28 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className="lg:col-span-7 flex flex-col justify-between rounded-[24px] border border-white/[0.08] bg-[#111116] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
                >
                    <div>
                        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                            <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                                    Interactive Topology
                                </p>
                                <h3 className="mt-1 text-[16px] font-semibold text-white">
                                    Click any node to trace its live path
                                </h3>
                            </div>
                            <span className="font-mono text-[11px] text-zinc-400">
                                1 Store • 3 Engines • 3 Rails
                            </span>
                        </div>

                        {/* Interactive 3-Column Graph with SVG Bezier Connectors */}
                        <div className="relative mt-6 py-2">
                            {/* Desktop SVG connectors */}
                            <svg
                                viewBox="0 0 600 240"
                                fill="none"
                                preserveAspectRatio="none"
                                className="hidden sm:block pointer-events-none absolute inset-0 h-full w-full"
                            >
                                {[
                                    { from: 'store' as NodeId, to: 'dispatch' as NodeId, d: 'M 155 120 C 205 120, 200 42, 232 42' },
                                    { from: 'store' as NodeId, to: 'custody' as NodeId, d: 'M 155 120 L 232 120' },
                                    { from: 'store' as NodeId, to: 'escrow' as NodeId, d: 'M 155 120 C 205 120, 200 198, 232 198' },
                                    { from: 'dispatch' as NodeId, to: 'riders' as NodeId, d: 'M 378 42 C 415 42, 415 42, 446 42' },
                                    { from: 'custody' as NodeId, to: 'riders' as NodeId, d: 'M 378 120 C 415 120, 415 42, 446 42' },
                                    { from: 'custody' as NodeId, to: 'buyer' as NodeId, d: 'M 378 120 L 446 120' },
                                    { from: 'escrow' as NodeId, to: 'bank' as NodeId, d: 'M 378 198 L 446 198' },
                                ].map((edge) => {
                                    const lit = isEdgeActive(edge.from, edge.to);
                                    return (
                                        <g key={`${edge.from}-${edge.to}`}>
                                            <path
                                                d={edge.d}
                                                stroke={lit ? active.accent : 'rgba(255,255,255,0.1)'}
                                                strokeWidth={lit ? 2 : 1}
                                                strokeDasharray={lit ? 'none' : '3 3'}
                                                className="transition-all duration-300"
                                            />
                                            {lit && (
                                                <path
                                                    d={edge.d}
                                                    stroke={active.accent}
                                                    strokeWidth="5"
                                                    strokeOpacity="0.22"
                                                />
                                            )}
                                        </g>
                                    );
                                })}
                            </svg>

                            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                                {/* Column 1: Lead */}
                                <div className="flex flex-col justify-center">
                                    {(['store'] as NodeId[]).map((id) => {
                                        const node = NODES[id];
                                        const lit = isHighlighted(id);
                                        return (
                                            <button
                                                key={id}
                                                type="button"
                                                onClick={() => setSelectedNode(id)}
                                                className={`flex items-center gap-3 rounded-[14px] border px-3.5 py-3 text-left transition-all ${
                                                    selectedNode === id
                                                        ? 'border-[#FF5B37]/60 bg-[#FF5B37]/10 shadow-[0_0_24px_rgba(255,91,55,0.18)]'
                                                        : lit
                                                          ? 'border-white/20 bg-white/[0.06]'
                                                          : 'border-white/[0.06] bg-[#0B0B10] opacity-55 hover:opacity-90'
                                                }`}
                                            >
                                                <Store className="h-4 w-4 shrink-0 text-[#FF5B37]" />
                                                <div className="min-w-0">
                                                    <p className="truncate text-[12.5px] font-semibold text-white">
                                                        {node.title}
                                                    </p>
                                                    <p className="text-[10.5px] text-zinc-400">{node.role}</p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Column 2: Core Engines */}
                                <div className="space-y-3">
                                    {(['dispatch', 'custody', 'escrow'] as NodeId[]).map((id) => {
                                        const node = NODES[id];
                                        const lit = isHighlighted(id);
                                        const Icon =
                                            id === 'dispatch' ? Zap : id === 'custody' ? Package : Shield;
                                        return (
                                            <button
                                                key={id}
                                                type="button"
                                                onClick={() => setSelectedNode(id)}
                                                className={`w-full flex items-center gap-2.5 rounded-[14px] border px-3.5 py-2.5 text-left transition-all ${
                                                    selectedNode === id
                                                        ? 'border-white/40 bg-white/[0.09]'
                                                        : lit
                                                          ? 'border-white/20 bg-white/[0.05]'
                                                          : 'border-white/[0.06] bg-[#0B0B10] opacity-50 hover:opacity-90'
                                                }`}
                                            >
                                                <Icon
                                                    className="h-3.5 w-3.5 shrink-0"
                                                    style={{ color: node.accent }}
                                                />
                                                <div className="min-w-0">
                                                    <p className="truncate text-[12px] font-semibold text-white">
                                                        {node.title}
                                                    </p>
                                                    <p className="text-[10px] text-zinc-400">{node.role}</p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Column 3: Edge Rails */}
                                <div className="space-y-3">
                                    {(['riders', 'buyer', 'bank'] as NodeId[]).map((id) => {
                                        const node = NODES[id];
                                        const lit = isHighlighted(id);
                                        const Icon =
                                            id === 'riders'
                                                ? Truck
                                                : id === 'buyer'
                                                  ? Smartphone
                                                  : CreditCard;
                                        return (
                                            <button
                                                key={id}
                                                type="button"
                                                onClick={() => setSelectedNode(id)}
                                                className={`w-full flex items-center gap-2.5 rounded-[14px] border px-3.5 py-2.5 text-left transition-all ${
                                                    selectedNode === id
                                                        ? 'border-white/40 bg-white/[0.09]'
                                                        : lit
                                                          ? 'border-white/20 bg-white/[0.05]'
                                                          : 'border-white/[0.06] bg-[#0B0B10] opacity-50 hover:opacity-90'
                                                }`}
                                            >
                                                <Icon
                                                    className="h-3.5 w-3.5 shrink-0"
                                                    style={{ color: node.accent }}
                                                />
                                                <div className="min-w-0">
                                                    <p className="truncate text-[12px] font-semibold text-white">
                                                        {node.title}
                                                    </p>
                                                    <p className="text-[10px] text-zinc-400">{node.role}</p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Selected Node Live Inspector */}
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={active.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.22 }}
                            className="mt-6 rounded-[16px] border border-white/[0.07] bg-[#0A0A0F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                            <div>
                                <div className="flex items-center gap-2">
                                    <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: active.accent }}
                                    />
                                    <span className="text-[13px] font-semibold text-white">
                                        {active.title}
                                    </span>
                                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                        {active.role}
                                    </span>
                                </div>
                                <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-400 max-w-md">
                                    {active.summary}
                                </p>
                            </div>
                            <div className="shrink-0 rounded-[12px] border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-left sm:text-right">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Live Benchmark
                                </p>
                                <p
                                    className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums"
                                    style={{ color: active.accent }}
                                >
                                    {active.metric}
                                </p>
                            </div>
                        </motion.div>
                    </AnimatePresence>
                </motion.div>

                {/* Right: Storefront Automation Controls (5 cols) */}
                <motion.div
                    initial={{ opacity: 0, y: 28 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className="lg:col-span-5 flex flex-col justify-between rounded-[24px] border border-white/[0.08] bg-[#111116] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
                >
                    <div>
                        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                            <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                                    Storefront Controls
                                </p>
                                <h3 className="mt-1 text-[16px] font-semibold text-white">
                                    Automations ({enabledCount} of {rules.length})
                                </h3>
                            </div>
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 font-mono text-[10.5px] text-zinc-300">
                                <Building2 className="h-3 w-3 text-[#FF5B37]" />
                                Ready
                            </span>
                        </div>

                        <div className="mt-4 space-y-2.5">
                            {rules.map((rule) => {
                                const isOpen = expandedRule === rule.id;
                                return (
                                    <div
                                        key={rule.id}
                                        className="rounded-[16px] border border-white/[0.07] bg-[#0B0B10] overflow-hidden transition-colors hover:border-white/[0.12]"
                                    >
                                        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setExpandedRule(isOpen ? null : rule.id)
                                                }
                                                className="flex-1 text-left min-w-0"
                                            >
                                                <p className="text-[13px] font-medium text-white truncate">
                                                    {rule.name}
                                                </p>
                                                <p className="mt-0.5 text-[11px] text-zinc-500 truncate">
                                                    {rule.subtitle}
                                                </p>
                                            </button>

                                            <div className="flex items-center gap-2.5 shrink-0">
                                                {/* Tactile spring toggle switch */}
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={rule.enabled}
                                                    aria-label={`Toggle ${rule.name}`}
                                                    onClick={() => toggleRule(rule.id)}
                                                    className={`relative inline-flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${
                                                        rule.enabled
                                                            ? 'bg-[#E00D42]'
                                                            : 'bg-zinc-800'
                                                    }`}
                                                >
                                                    <motion.span
                                                        layout
                                                        transition={{
                                                            type: 'spring',
                                                            stiffness: 520,
                                                            damping: 34,
                                                        }}
                                                        className={`h-5 w-5 rounded-full bg-white shadow-sm ${
                                                            rule.enabled ? 'ml-auto' : 'mr-auto'
                                                        }`}
                                                    />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedRule(isOpen ? null : rule.id)
                                                    }
                                                    aria-label="Expand rule details"
                                                    className="p-1 text-zinc-500 hover:text-zinc-200 transition"
                                                >
                                                    <ChevronDown
                                                        className={`h-4 w-4 transition-transform duration-200 ${
                                                            isOpen ? 'rotate-180' : ''
                                                        }`}
                                                    />
                                                </button>
                                            </div>
                                        </div>

                                        <AnimatePresence initial={false}>
                                            {isOpen && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.22 }}
                                                    className="overflow-hidden border-t border-white/[0.06] bg-white/[0.015]"
                                                >
                                                    <div className="px-4 py-3 space-y-1.5">
                                                        {rule.details.map((line) => (
                                                            <p
                                                                key={line}
                                                                className="flex items-center gap-2 font-mono text-[11px] text-zinc-400"
                                                            >
                                                                <span className="h-1 w-1 rounded-full bg-[#FF5B37]" />
                                                                {line}
                                                            </p>
                                                        ))}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/[0.07] flex items-center justify-between text-[11.5px] font-mono text-zinc-400">
                        <span>Storefront protection score</span>
                        <span className="text-emerald-400 font-semibold tabular-nums">
                            {Math.round((enabledCount / rules.length) * 100)}% active
                        </span>
                    </div>
                </motion.div>
            </div>
        </section>
    );
}
