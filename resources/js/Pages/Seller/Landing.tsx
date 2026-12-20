import React, { useState, useEffect, useMemo } from 'react';
import { Head, Link } from '@inertiajs/react';
import BagooLogo from '@/Components/BagooLogo';
import AsciiHorizonCanvas from '@/Components/Seller/AsciiHorizonCanvas';
import { getDomainUrl } from '@/utils/domain';
import {
    ArrowRight,
    ArrowUpRight,
    BarChart3,
    Bell,
    Check,
    ChevronDown,
    Clock,
    Layers,
    Package,
    Printer,
    ScanLine,
    ShieldCheck,
    Sliders,
    Truck,
    Wallet,
} from 'lucide-react';

type RailSection = 'planner' | 'orders' | 'payouts' | 'waybills';

interface DemoOrder {
    id: string;
    product: string;
    route: string;
    price: number;
    stage: 'Unpacked' | 'A6 Ready' | 'In Transit' | 'Remitted';
}

const INITIAL_ORDERS: DemoOrder[] = [
    { id: 'BGO-8841', product: 'Artisan Leather Bag', route: 'Biñan -> Makati', price: 2450, stage: 'Unpacked' },
    { id: 'BGO-8839', product: 'Single-Origin Roast (2x)', route: 'Sta. Cruz -> Pasig', price: 1160, stage: 'A6 Ready' },
    { id: 'BGO-8834', product: 'Heavyweight Boxy Tee', route: 'Calamba -> Laguna', price: 850, stage: 'In Transit' },
    { id: 'BGO-8828', product: 'Stoneware Ceramic Mug', route: 'San Pedro -> Taguig', price: 650, stage: 'Remitted' },
];

const SHOWCASE_PRODUCTS = [
    { id: 'leather-bag', name: 'Handcrafted Artisan Leather Bag', category: 'Leathercraft', price: 2450, image: '/images/carousel/leather-bag.jpg' },
    { id: 'craft-coffee', name: 'Cordillera Single-Origin Roast', category: 'Specialty Coffee', price: 580, image: '/images/carousel/craft-coffee.jpg' },
    { id: 'ceramic-mug', name: 'Speckled Stoneware Ceramic Mug', category: 'Ceramics', price: 650, image: '/images/carousel/ceramic-mug.jpg' },
    { id: 'crossbody-sling', name: 'Technical Everyday Carry Sling', category: 'Bags & EDC', price: 1450, image: '/images/carousel/crossbody-sling.jpg' },
    { id: 'botanical-candle', name: 'Botanical Soy Wax Candle', category: 'Apothecary', price: 480, image: '/images/carousel/botanical-candle.jpg' },
    { id: 'streetwear-tee', name: 'Heavyweight Washed Boxy Tee', category: 'Streetwear', price: 850, image: '/images/carousel/streetwear-tee.jpg' },
];

const RELAY_NODES = [
    {
        id: 'shop',
        index: '01',
        label: 'Your Shop',
        tag: 'A6 Thermal Waybill',
        accent: '#E00D42',
        summary: 'Accept an order to reveal recipient details, freeze the shipping route, and print a standard A6 barcode label in one click.',
        rules: [
            'Recipient street address and phone stay locked until acceptance',
            'Tariff and route freeze at checkout — future edits never alter past orders',
            'Volumetric weight calculated automatically (L x W x H / 3,500)',
        ],
    },
    {
        id: 'pickup',
        index: '02',
        label: 'Doorstep Rider',
        tag: 'Actual Barcode Scan',
        accent: '#111318',
        summary: 'No courier branch queues. Your assigned pickup rider scans the physical waybill at your door to transfer custody with timestamped proof.',
        rules: [
            'Status never advances without an actual scan event',
            'Automatic pickup escalation if a claim stalls past 24 hours',
            'Immutable custody handoff visible in Seller Operations',
        ],
    },
    {
        id: 'hub',
        index: '03',
        label: 'Hub Routing',
        tag: 'Bypass or Mother Bag',
        accent: '#0F766E',
        summary: 'Same-Bayan-Hub parcels bypass the Mother Hub directly to local delivery. Cross-region parcels consolidate into numbered, tamper-sealed Mother Bags.',
        rules: [
            'Intra-hub bypass cuts transit hops on nearby town deliveries',
            'Sealed Mother Bags scan onto linehaul manifests atomically',
            'Misrouted scans trigger an immediate hold with recovery routing',
        ],
    },
    {
        id: 'cod',
        index: '04',
        label: 'COD & Ledger',
        tag: '90% Automatic Release',
        accent: '#15803D',
        summary: 'Valid photo proof of delivery and payment verification complete the order automatically and release 90% of product proceeds into your ledger.',
        rules: [
            '10% flat platform commission on product sales only',
            'Shipping pool stays completely separate from merchant revenue',
            'Riders cannot close duty until collected COD cash is remitted at the hub',
        ],
    },
];

const FAQS = [
    {
        q: 'What do I need to open a store on BagooPH?',
        a: 'Only 1 valid ID (a Student ID for campus creators or any government-issued ID), basic contact info, and your pickup address. No DTI, SEC, or BIR paperwork is required.',
    },
    {
        q: 'How does the 10% flat commission work?',
        a: 'BagooPH takes 10% strictly on product proceeds of completed orders. You keep 90%. Shipping is funded separately by the buyer using the PHP 50 base (first 1 kg) + PHP 20 per extra started kilogram tariff.',
    },
    {
        q: 'When are my Cash on Delivery proceeds released?',
        a: 'Once the delivery rider records valid photo proof and payment verification, the order completes automatically and releases your 90% proceeds to your seller ledger.',
    },
    {
        q: 'Do I have to drop off packages at a branch?',
        a: 'No. Pack your parcel with its printed A6 waybill, tap Ready for Pickup, and an assigned pickup rider collects directly from your home, dorm, or studio.',
    },
];

const formatPHP = (amount: number) => `₱${Math.round(amount).toLocaleString('en-PH')}`;

/**
 * Minimal sculpted analog clock card showing live Asia/Manila time
 * and the 16:00 PHT same-day hub dispatch cutoff.
 */
function ManilaCutoffClock() {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const manilaParts = useMemo(() => {
        const fmt = new Intl.DateTimeFormat('en-PH', {
            timeZone: 'Asia/Manila',
            hour: 'numeric',
            minute: 'numeric',
            second: 'numeric',
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour12: false,
        });
        const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
        const hour = Number(parts.hour || 0) % 24;
        const minute = Number(parts.minute || 0);
        const second = Number(parts.second || 0);
        const displayHour = hour % 12 || 12;
        const ampm = hour >= 12 ? 'pm' : 'am';
        const pad = (n: number) => String(n).padStart(2, '0');
        const beforeCutoff = hour < 16;
        return {
            hourDeg: (hour % 12) * 30 + minute * 0.5,
            minDeg: minute * 6,
            secDeg: second * 6,
            label: `${displayHour}:${pad(minute)} ${ampm}`,
            dateLine: `${parts.weekday}, ${parts.day} ${parts.month}`,
            cutoffNote: beforeCutoff ? 'Same-day 4pm PHT cutoff open' : 'Next dispatch: tomorrow 8am PHT',
        };
    }, [now]);

    return (
        <div className="rounded-[22px] bg-[#F7F9FC] p-5 shadow-[0_14px_30px_-16px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,1)] flex items-center gap-5">
            {/* Minimal Analog Dial */}
            <div className="relative w-20 h-20 rounded-full bg-[#EDF1F7] shrink-0 shadow-[inset_0_2px_6px_rgba(15,23,42,0.09),0_1px_0_rgba(255,255,255,0.9)] flex items-center justify-center">
                {[0, 90, 180, 270].map((deg) => (
                    <span
                        key={deg}
                        style={{ transform: `rotate(${deg}deg) translateY(-30px)` }}
                        className="absolute w-1 h-1 rounded-full bg-slate-400/70"
                    />
                ))}
                {/* Hour hand */}
                <span
                    style={{ transform: `translate(-50%, -100%) rotate(${manilaParts.hourDeg}deg)` }}
                    className="absolute left-1/2 top-1/2 w-[2.5px] h-5 rounded-full bg-[#111318] origin-bottom"
                />
                {/* Minute hand */}
                <span
                    style={{ transform: `translate(-50%, -100%) rotate(${manilaParts.minDeg}deg)` }}
                    className="absolute left-1/2 top-1/2 w-[2px] h-7 rounded-full bg-slate-600 origin-bottom"
                />
                {/* Crimson second hand */}
                <span
                    style={{ transform: `translate(-50%, -100%) rotate(${manilaParts.secDeg}deg)` }}
                    className="absolute left-1/2 top-1/2 w-[1.5px] h-7 rounded-full bg-[#E00D42] origin-bottom"
                />
                <span className="w-2 h-2 rounded-full bg-[#111318] z-10 ring-2 ring-white" />
            </div>

            <div className="min-w-0 text-left">
                <div className="text-xl font-bold tracking-tight tabular-nums text-[#111318]">
                    {manilaParts.label}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{manilaParts.dateLine} · Manila</div>
                <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#E00D42]">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span className="truncate">{manilaParts.cutoffNote}</span>
                </div>
            </div>
        </div>
    );
}

export default function SellerLanding() {
    const [scrolledPastHero, setScrolledPastHero] = useState(false);
    const [activeRail, setActiveRail] = useState<RailSection>('planner');
    const [orders, setOrders] = useState<DemoOrder[]>(INITIAL_ORDERS);
    const [activeRelayIdx, setActiveRelayIdx] = useState(0);
    const [openFaq, setOpenFaq] = useState<number | null>(0);

    // Live Economics State
    const [itemPrice, setItemPrice] = useState(1450);
    const [weightKg, setWeightKg] = useState(1.0);
    const [monthlyOrders, setMonthlyOrders] = useState(100);

    useEffect(() => {
        const onScroll = () => setScrolledPastHero(window.scrollY > window.innerHeight * 0.78);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const advanceOrder = (id: string) => {
        const cycle: DemoOrder['stage'][] = ['Unpacked', 'A6 Ready', 'In Transit', 'Remitted'];
        setOrders((prev) =>
            prev.map((o) => {
                if (o.id !== id) return o;
                const next = cycle[(cycle.indexOf(o.stage) + 1) % cycle.length];
                return { ...o, stage: next };
            })
        );
    };

    const economics = useMemo(() => {
        const sellerKeep = itemPrice * 0.9;
        const bagooFee = itemPrice * 0.1;
        const extraKg = Math.max(0, Math.ceil(weightKg - 1));
        const shipping = 50 + extraKg * 20;
        const monthlyTakeHome = sellerKeep * monthlyOrders;
        const monthlySaved = (itemPrice * 0.25 - bagooFee) * monthlyOrders;
        return { sellerKeep, bagooFee, extraKg, shipping, monthlyTakeHome, monthlySaved };
    }, [itemPrice, weightKg, monthlyOrders]);

    const stageCounts = useMemo(() => {
        return {
            Unpacked: orders.filter((o) => o.stage === 'Unpacked').length,
            'A6 Ready': orders.filter((o) => o.stage === 'A6 Ready').length,
            'In Transit': orders.filter((o) => o.stage === 'In Transit').length,
            Remitted: orders.filter((o) => o.stage === 'Remitted').length,
        };
    }, [orders]);

    const activeRelay = RELAY_NODES[activeRelayIdx];

    return (
        <div className="min-h-screen bg-[#E8ECF2] text-[#111318] font-sans selection:bg-[#E00D42] selection:text-white antialiased">
            <Head>
                <title>BagooPH — Seller Infrastructure</title>
                <meta
                    name="description"
                    content="Philippine merchant commerce and hub logistics. 10% flat commission, automated A6 waybills, and direct Cash on Delivery remittance."
                />
                <meta property="og:title" content="BagooPH — Seller Infrastructure" />
                <meta
                    property="og:description"
                    content="10% flat commission, automated Philippine hub routing, and direct COD remittance."
                />
                <meta property="og:image" content="/bagoo.svg" />
                <meta property="og:type" content="website" />
            </Head>

            {/* QUIET CENTERED-MARK NAVIGATION (REF 1 SILHOUETTE) */}
            <header
                className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
                    scrolledPastHero
                        ? 'bg-[#E8ECF2]/82 backdrop-blur-xl shadow-[0_1px_0_rgba(15,23,42,0.06)] text-[#111318]'
                        : 'bg-transparent text-white'
                }`}
            >
                <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
                    <nav
                        className={`hidden md:flex items-center gap-7 text-[13px] font-medium ${
                            scrolledPastHero ? 'text-slate-600' : 'text-white/65'
                        }`}
                    >
                        <a href="#workspace" className={scrolledPastHero ? 'hover:text-[#111318] transition' : 'hover:text-white transition'}>
                            Workspace
                        </a>
                        <a href="#relay" className={scrolledPastHero ? 'hover:text-[#111318] transition' : 'hover:text-white transition'}>
                            Relay
                        </a>
                        <a href="#economics" className={scrolledPastHero ? 'hover:text-[#111318] transition' : 'hover:text-white transition'}>
                            Economics
                        </a>
                        <a href="#merchants" className={scrolledPastHero ? 'hover:text-[#111318] transition' : 'hover:text-white transition'}>
                            Merchants
                        </a>
                    </nav>

                    {/* Centered Brand Emblem */}
                    <Link href="/" className="flex items-center gap-2.5 group md:absolute md:left-1/2 md:-translate-x-1/2">
                        <BagooLogo className="w-7 h-7 transition-transform duration-200 group-hover:scale-105" rounded="rounded-[8px]" />
                        <span className={`text-sm font-bold tracking-tight ${scrolledPastHero ? 'text-[#111318]' : 'text-white'}`}>
                            Bagoo<span className="text-[#E00D42]">PH</span>
                        </span>
                    </Link>

                    <div className="flex items-center gap-3">
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className={`text-[13px] font-medium px-3 py-1.5 rounded-full transition ${
                                scrolledPastHero
                                    ? 'text-slate-700 hover:bg-black/5'
                                    : 'text-white/75 hover:text-white hover:bg-white/10'
                            }`}
                        >
                            Sign in
                        </a>
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className={`text-[13px] font-semibold px-4 py-1.5 rounded-full transition active:scale-[0.98] ${
                                scrolledPastHero
                                    ? 'bg-[#111318] text-white hover:bg-black'
                                    : 'bg-white text-[#07080B] hover:bg-slate-100'
                            }`}
                        >
                            Open store
                        </a>
                    </div>
                </div>
            </header>

            {/* 1. FULL-VIEWPORT OBSIDIAN HORIZON STAGE (TRUE REFERENCE 1 ATMOSPHERE) */}
            <section className="relative min-h-[94vh] bg-[#050608] text-white flex flex-col items-center justify-center overflow-hidden px-5 pt-24 pb-32">
                {/* Full-bleed interactive ASCII + luminous crimson planetary arc */}
                <div className="pointer-events-none absolute inset-0">
                    <AsciiHorizonCanvas />
                </div>

                {/* Centered ultra-clean hero statement — explicit text-white to beat base CSS */}
                <div className="relative z-10 max-w-3xl mx-auto text-center -mt-20 sm:-mt-28">
                    <h1 className="text-4xl sm:text-5xl md:text-[3.75rem] font-semibold tracking-[-0.035em] leading-[1.08] text-white">
                        Merchant infrastructure,
                        <br />
                        built for the Philippines.
                    </h1>

                    <p className="mt-5 text-sm sm:text-base text-white/60 max-w-md mx-auto leading-relaxed font-normal">
                        10% flat commission. Automated hub routing. Direct Cash on Delivery remitted straight to your ledger.
                    </p>

                    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white text-[#07080B] hover:bg-slate-100 text-[13px] font-semibold tracking-tight transition active:scale-[0.98] shadow-[0_10px_30px_-8px_rgba(255,255,255,0.4)]"
                        >
                            <span>Open your store</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#0D0F14]/80 hover:bg-[#151821] text-white text-[13px] font-medium transition backdrop-blur-md shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22),0_0_24px_-6px_rgba(224,13,66,0.55)]"
                        >
                            <span>Merchant sign in</span>
                        </a>
                    </div>
                </div>

                {/* Quiet bottom scroll cue */}
                <a
                    href="#workspace"
                    className="absolute bottom-7 left-1/2 -translate-x-1/2 z-10 text-[11px] uppercase tracking-[0.2em] text-white/45 hover:text-white/80 transition"
                >
                    Explore workspace
                </a>
            </section>

            {/* 2. SCULPTED TACTILE SELLER WORKSPACE (TRUE REFERENCE 2 ARCHITECTURE) */}
            <section id="workspace" className="max-w-6xl mx-auto px-4 sm:px-8 pt-20 sm:pt-28 pb-16 scroll-mt-16">
                <div className="max-w-2xl mb-10 sm:mb-12">
                    <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] leading-[1.08] text-[#111318]">
                        Calm operations,
                        <br />
                        <span className="text-slate-500">zero dashboard clutter.</span>
                    </h2>
                    <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
                        Every order, A6 thermal waybill, and COD remittance lives in one quiet tactile cockpit. Click any icon on the rail or click an order below to step through its live state.
                    </p>
                </div>

                {/* Tactile Soft-Sculpted App Shell */}
                <div className="rounded-[32px] bg-[#F2F5FA] p-3 sm:p-4 shadow-[0_32px_70px_-28px_rgba(15,23,42,0.22),0_2px_6px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,1)]">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                        {/* Left Floating Vertical Icon Rail (Ref 2 Signature) */}
                        <div className="lg:col-span-1 flex lg:flex-col items-center justify-between lg:justify-start gap-2 rounded-[24px] bg-white/90 p-2.5 shadow-[0_12px_28px_-14px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)]">
                            <div className="w-10 h-10 rounded-[14px] bg-[#161822] text-white flex items-center justify-center shadow-[0_8px_18px_-6px_rgba(22,24,34,0.6)] shrink-0">
                                <BagooLogo className="w-5 h-5" rounded="rounded-[6px]" />
                            </div>

                            <div className="flex lg:flex-col items-center gap-1.5 lg:mt-3">
                                {([
                                    { id: 'planner', label: 'Dispatch Queue', icon: Layers },
                                    { id: 'orders', label: 'Active Orders', icon: Package },
                                    { id: 'waybills', label: 'A6 Waybills', icon: Printer },
                                    { id: 'payouts', label: 'COD Ledger', icon: Wallet },
                                ] as const).map((item) => {
                                    const Icon = item.icon;
                                    const active = activeRail === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            title={item.label}
                                            aria-label={item.label}
                                            onClick={() => setActiveRail(item.id)}
                                            className={`w-10 h-10 rounded-[13px] flex items-center justify-center transition-all ${
                                                active
                                                    ? 'bg-[#E9EEF6] text-[#111318] shadow-[inset_0_2px_4px_rgba(15,23,42,0.08)]'
                                                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100/70'
                                            }`}
                                        >
                                            <Icon className="w-[18px] h-[18px]" />
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="hidden lg:flex flex-col items-center gap-2 mt-auto pt-4">
                                <span className="w-10 h-10 rounded-[13px] flex items-center justify-center text-slate-400">
                                    <Bell className="w-[18px] h-[18px]" />
                                </span>
                                <span className="w-10 h-10 rounded-[13px] flex items-center justify-center text-slate-400">
                                    <Sliders className="w-[18px] h-[18px]" />
                                </span>
                            </div>
                        </div>

                        {/* Middle Recessed Tactile Column (Planner + Live Manila Clock) */}
                        <div className="lg:col-span-5 rounded-[24px] bg-[#E9EEF5] p-5 shadow-[inset_0_2px_6px_rgba(15,23,42,0.05)] flex flex-col justify-between gap-4">
                            <div>
                                <div className="flex items-center justify-between mb-4">
                                    <div>
                                        <div className="text-[11px] font-medium text-slate-500">Hub MNL-01 · Main</div>
                                        <div className="text-lg font-bold tracking-tight text-[#111318]">Dispatch Board</div>
                                    </div>
                                    <span className="px-2.5 py-1 rounded-full bg-white text-[11px] font-semibold text-[#E00D42] shadow-[0_4px_10px_-4px_rgba(15,23,42,0.12)]">
                                        90% Keep
                                    </span>
                                </div>

                                <div className="space-y-2">
                                    {([
                                        { key: 'Unpacked', desc: 'Awaiting seller pack' },
                                        { key: 'A6 Ready', desc: 'Waybill printed, pickup queued' },
                                        { key: 'In Transit', desc: 'Scanned at hub relay' },
                                        { key: 'Remitted', desc: 'COD settled to ledger' },
                                    ] as const).map((row) => (
                                        <div
                                            key={row.key}
                                            className="rounded-[16px] bg-[#F7F9FC] px-4 py-3 flex items-center justify-between shadow-[0_8px_18px_-12px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)]"
                                        >
                                            <div>
                                                <div className="text-[13px] font-semibold text-[#111318]">{row.key}</div>
                                                <div className="text-[11px] text-slate-500">{row.desc}</div>
                                            </div>
                                            <span className="w-7 h-7 rounded-[10px] bg-[#E8ECF2] text-[#111318] text-xs font-bold tabular-nums flex items-center justify-center">
                                                {stageCounts[row.key]}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <ManilaCutoffClock />
                        </div>

                        {/* Right Tactile Action Surface */}
                        <div className="lg:col-span-6 rounded-[24px] bg-white p-5 sm:p-6 shadow-[0_14px_32px_-18px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,1)] flex flex-col justify-between gap-5">
                            <div>
                                <div className="flex items-center justify-between gap-3 mb-5">
                                    <div>
                                        <div className="text-base font-bold tracking-tight text-[#111318]">
                                            {activeRail === 'planner' && 'Live Fulfillment Queue'}
                                            {activeRail === 'orders' && 'Active Store Orders'}
                                            {activeRail === 'waybills' && 'A6 Thermal Waybills'}
                                            {activeRail === 'payouts' && '90% Seller Ledger'}
                                        </div>
                                        <div className="text-xs text-slate-500 mt-0.5">
                                            {activeRail === 'payouts'
                                                ? 'Product proceeds release automatically on verified POD'
                                                : 'Click any row to simulate the next verified scan state'}
                                        </div>
                                    </div>
                                    <a
                                        href={getDomainUrl('seller', '/register')}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#E00D42] hover:underline shrink-0"
                                    >
                                        <span>Try real portal</span>
                                        <ArrowUpRight className="w-3.5 h-3.5" />
                                    </a>
                                </div>

                                {activeRail === 'payouts' ? (
                                    <div className="space-y-4">
                                        <div className="rounded-[20px] bg-[#F2F5FA] p-5">
                                            <div className="text-xs font-medium text-slate-500">Available Seller Balance</div>
                                            <div className="mt-1.5 text-4xl font-extrabold tracking-tight tabular-nums text-[#111318]">
                                                ₱12,645.00
                                            </div>
                                            <div className="mt-2 text-xs text-emerald-700 font-medium">
                                                90% net of ₱14,050 gross · ₱1,405 platform fee
                                            </div>
                                            <div className="mt-4 h-2.5 rounded-full bg-[#DCE2EC] overflow-hidden flex">
                                                <div className="w-[90%] bg-[#111318] rounded-l-full" />
                                                <div className="w-[10%] bg-[#E00D42] rounded-r-full" />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="rounded-[18px] bg-[#F7F9FC] p-4 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.16)]">
                                                <div className="text-[11px] text-slate-500">Shipping Pool</div>
                                                <div className="mt-1 text-base font-bold text-[#111318]">Separate</div>
                                                <div className="text-[11px] text-slate-500 mt-0.5">Paid by buyer at checkout</div>
                                            </div>
                                            <div className="rounded-[18px] bg-[#F7F9FC] p-4 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.16)]">
                                                <div className="text-[11px] text-slate-500">COD Guard</div>
                                                <div className="mt-1 text-base font-bold text-emerald-700">Reconciled</div>
                                                <div className="text-[11px] text-slate-500 mt-0.5">Hub receipt closes shift</div>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-2.5">
                                        {orders.map((order) => (
                                            <button
                                                key={order.id}
                                                type="button"
                                                onClick={() => advanceOrder(order.id)}
                                                className="w-full text-left rounded-[18px] bg-[#F5F7FB] hover:bg-[#EDF1F8] px-4 py-3.5 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-bold tabular-nums text-[#111318]">{order.id}</span>
                                                        <span className="text-xs font-medium text-slate-700 truncate">{order.product}</span>
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 mt-0.5">{order.route}</div>
                                                </div>
                                                <div className="flex items-center gap-2.5 shrink-0">
                                                    <span
                                                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                                            order.stage === 'Remitted'
                                                                ? 'bg-[#E6F7EE] text-emerald-800'
                                                                : order.stage === 'A6 Ready'
                                                                ? 'bg-[#FCE7EA] text-[#A1052B]'
                                                                : 'bg-white text-slate-700 shadow-[0_2px_6px_-2px_rgba(15,23,42,0.12)]'
                                                        }`}
                                                    >
                                                        {order.stage}
                                                    </span>
                                                    <span className="text-xs font-bold tabular-nums text-[#111318] w-16 text-right">
                                                        {formatPHP(order.price)}
                                                    </span>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="pt-4 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1.5">
                                    <ShieldCheck className="w-4 h-4 text-[#E00D42]" />
                                    <span>Real barcode scans required at every custody transfer</span>
                                </span>
                                <span className="font-semibold text-[#111318] tabular-nums">10% flat commission</span>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 3. ARCHITECTURAL NODE FLOW (INSPIRED BY REF 2 RIGHT CARD SILHOUETTE) */}
            <section id="relay" className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24 scroll-mt-16">
                <div className="rounded-[34px] bg-[#F3F2EE] overflow-hidden shadow-[0_28px_64px_-28px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.9)]">
                    {/* Organic dark top arch bar echoing Ref 2 right panel */}
                    <div className="bg-[#1B1D22] text-white px-6 sm:px-10 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-white">
                                Logistics Relay Architecture
                            </h2>
                            <p className="text-xs sm:text-sm text-white/60 mt-1">
                                Inspect how a parcel moves from your table to the buyer&apos;s doorstep.
                            </p>
                        </div>
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#111318] text-xs font-semibold shadow-sm shrink-0">
                            <Truck className="w-3.5 h-3.5 text-[#E00D42]" />
                            <span>Bayan Hub + Mother Hub v2</span>
                        </div>
                    </div>

                    <div className="p-6 sm:p-10">
                        {/* Connected Node Track */}
                        <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {RELAY_NODES.map((node, idx) => {
                                const active = idx === activeRelayIdx;
                                return (
                                    <button
                                        key={node.id}
                                        type="button"
                                        onClick={() => setActiveRelayIdx(idx)}
                                        className={`text-left rounded-[22px] p-5 transition-all duration-200 ${
                                            active
                                                ? 'bg-[#161820] text-white shadow-[0_22px_40px_-18px_rgba(15,23,42,0.55)] -translate-y-0.5'
                                                : 'bg-white/90 text-[#111318] shadow-[0_10px_24px_-16px_rgba(15,23,42,0.16)] hover:bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span
                                                style={{ backgroundColor: active ? '#E00D42' : '#ECEAE4', color: active ? '#FFFFFF' : '#111318' }}
                                                className="px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums"
                                            >
                                                {node.index}
                                            </span>
                                            <span className={`text-[11px] font-medium ${active ? 'text-white/55' : 'text-slate-500'}`}>
                                                {node.tag}
                                            </span>
                                        </div>
                                        <div className="mt-5 text-base font-bold tracking-tight">{node.label}</div>
                                        <div className={`mt-2 h-1 rounded-full w-10 ${active ? 'bg-[#E00D42]' : 'bg-black/10'}`} />
                                    </button>
                                );
                            })}
                        </div>

                        {/* Active Node Architectural Detail */}
                        <div className="mt-6 rounded-[26px] bg-white p-6 sm:p-8 shadow-[0_14px_32px_-20px_rgba(15,23,42,0.14)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                            <div className="lg:col-span-5 space-y-3">
                                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F3F2EE] text-[#111318] text-xs font-semibold">
                                    <ScanLine className="w-3.5 h-3.5 text-[#E00D42]" />
                                    <span>Stage {activeRelay.index} · {activeRelay.label}</span>
                                </span>
                                <h3 className="text-2xl font-bold tracking-tight text-[#111318]">
                                    {activeRelay.tag}
                                </h3>
                                <p className="text-sm text-slate-600 leading-relaxed">
                                    {activeRelay.summary}
                                </p>
                            </div>
                            <div className="lg:col-span-7 grid grid-cols-1 gap-2.5">
                                {activeRelay.rules.map((rule) => (
                                    <div
                                        key={rule}
                                        className="rounded-[16px] bg-[#F7F6F2] px-4 py-3.5 flex items-start gap-3"
                                    >
                                        <span className="mt-0.5 w-5 h-5 rounded-full bg-[#161820] text-white flex items-center justify-center shrink-0">
                                            <Check className="w-3 h-3" />
                                        </span>
                                        <span className="text-xs sm:text-sm text-slate-700 leading-snug">{rule}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 4. INTERACTIVE ECONOMICS STUDIO (REAL BAGOO V2 MATH) */}
            <section id="economics" className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24 scroll-mt-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-5">
                        <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] leading-[1.06] text-[#111318]">
                            Keep 90%.
                            <br />
                            <span className="text-slate-500">Verify the math.</span>
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Adjust your product price, parcel weight, and monthly order count. Shipping stays in a separate buyer-funded pool so your product margin stays predictable.
                        </p>

                        <div className="space-y-3.5 pt-2">
                            <div className="rounded-[20px] bg-[#F7F9FC] p-4 shadow-[0_12px_26px_-16px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)]">
                                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                                    <span className="text-slate-600">Selling price</span>
                                    <span className="tabular-nums text-sm text-[#111318]">{formatPHP(itemPrice)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={150}
                                    max={15000}
                                    step={50}
                                    value={itemPrice}
                                    onChange={(e) => setItemPrice(Number(e.target.value))}
                                    aria-label="Selling price"
                                    className="w-full accent-[#E00D42] cursor-pointer"
                                />
                            </div>

                            <div className="rounded-[20px] bg-[#F7F9FC] p-4 shadow-[0_12px_26px_-16px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)]">
                                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                                    <span className="text-slate-600">Parcel billable weight</span>
                                    <span className="tabular-nums text-sm text-[#111318]">{weightKg.toFixed(1)} kg</span>
                                </div>
                                <input
                                    type="range"
                                    min={0.5}
                                    max={10}
                                    step={0.5}
                                    value={weightKg}
                                    onChange={(e) => setWeightKg(Number(e.target.value))}
                                    aria-label="Parcel billable weight"
                                    className="w-full accent-[#111318] cursor-pointer"
                                />
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-xs font-semibold text-slate-600">Orders / month</span>
                                <div className="inline-flex p-1 rounded-full bg-[#DCE2EC] shadow-[inset_0_2px_4px_rgba(15,23,42,0.08)]">
                                    {[25, 100, 300, 1000].map((qty) => (
                                        <button
                                            key={qty}
                                            type="button"
                                            onClick={() => setMonthlyOrders(qty)}
                                            className={`px-3.5 py-1 rounded-full text-xs font-semibold tabular-nums transition ${
                                                monthlyOrders === qty
                                                    ? 'bg-white text-[#111318] shadow-[0_4px_10px_-4px_rgba(15,23,42,0.2)]'
                                                    : 'text-slate-600 hover:text-[#111318]'
                                            }`}
                                        >
                                            {qty}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-7">
                        <div className="rounded-[30px] bg-[#F7F9FC] p-6 sm:p-9 shadow-[0_28px_64px_-28px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,1)] space-y-6">
                            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/[0.06]">
                                <div>
                                    <div className="text-xs font-semibold text-slate-500">Projected monthly take-home</div>
                                    <div className="mt-1.5 text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-[#111318]">
                                        {formatPHP(economics.monthlyTakeHome)}
                                    </div>
                                </div>
                                <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E6F7EE] text-emerald-800 text-xs font-bold tabular-nums">
                                    <BarChart3 className="w-3.5 h-3.5" />
                                    <span>+{formatPHP(economics.monthlySaved)} vs 25% fee</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                                <div className="rounded-[20px] bg-white p-4 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.14)]">
                                    <div className="text-[11px] text-slate-500">You keep / order</div>
                                    <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#111318]">
                                        {formatPHP(economics.sellerKeep)}
                                    </div>
                                    <div className="text-[11px] font-semibold text-emerald-700 mt-1">90% product share</div>
                                </div>
                                <div className="rounded-[20px] bg-white p-4 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.14)]">
                                    <div className="text-[11px] text-slate-500">Bagoo fee / order</div>
                                    <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#E00D42]">
                                        {formatPHP(economics.bagooFee)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-1">10% flat commission</div>
                                </div>
                                <div className="rounded-[20px] bg-white p-4 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.14)]">
                                    <div className="text-[11px] text-slate-500">Buyer shipping</div>
                                    <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#111318]">
                                        {formatPHP(economics.shipping)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-1">
                                        ₱50 base{economics.extraKg > 0 ? ` + ${economics.extraKg}x ₱20` : ' (<=1 kg)'}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 5. EDITORIAL MERCHANT CATALOG */}
            <section id="merchants" className="max-w-6xl mx-auto px-4 sm:px-8 py-16 sm:py-24 scroll-mt-16">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                    <div>
                        <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#111318]">
                            Built for independent Philippine brands.
                        </h2>
                        <p className="mt-2 text-sm text-slate-600">
                            1 valid ID to onboard. Zero DTI, SEC, or BIR bottlenecks.
                        </p>
                    </div>
                    <a
                        href={getDomainUrl('seller', '/register')}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E00D42] hover:underline"
                    >
                        <span>Start listing today</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {SHOWCASE_PRODUCTS.map((prod) => (
                        <div
                            key={prod.id}
                            className="group rounded-[24px] bg-[#F7F9FC] p-2.5 shadow-[0_14px_30px_-18px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,1)] transition duration-300 hover:-translate-y-1"
                        >
                            <div className="relative aspect-[4/3] rounded-[18px] overflow-hidden bg-slate-200">
                                <img
                                    src={prod.image}
                                    alt={prod.name}
                                    loading="lazy"
                                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md text-[11px] font-medium text-white">
                                    {prod.category}
                                </span>
                            </div>
                            <div className="px-2.5 pt-3.5 pb-1.5">
                                <div className="text-sm font-bold tracking-tight text-[#111318]">{prod.name}</div>
                                <div className="mt-1.5 flex items-center justify-between text-xs tabular-nums">
                                    <span className="text-slate-500">Price {formatPHP(prod.price)}</span>
                                    <span className="font-bold text-[#E00D42]">You keep {formatPHP(prod.price * 0.9)}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* 6. CALM FAQ */}
            <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-8 py-16 sm:py-24 scroll-mt-16">
                <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-center text-[#111318] mb-10">
                    Questions answered.
                </h2>
                <div className="space-y-3">
                    {FAQS.map((faq, idx) => {
                        const isOpen = openFaq === idx;
                        return (
                            <div
                                key={faq.q}
                                className="rounded-[20px] bg-[#F7F9FC] shadow-[0_12px_26px_-18px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,1)] overflow-hidden"
                            >
                                <button
                                    type="button"
                                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                                    className="w-full px-6 py-4.5 text-left flex items-center justify-between gap-4"
                                >
                                    <span className="text-sm sm:text-base font-bold text-[#111318]">{faq.q}</span>
                                    <ChevronDown
                                        className={`w-4 h-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                                            isOpen ? 'rotate-180 text-[#E00D42]' : ''
                                        }`}
                                    />
                                </button>
                                {isOpen && (
                                    <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">
                                        {faq.a}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* 7. CLOSING OBSIDIAN HORIZON + PORTAL FOOTER */}
            <section className="relative bg-[#050608] text-white overflow-hidden">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-[-140px] h-[380px]"
                    style={{
                        background:
                            'radial-gradient(ellipse 58% 52% at 50% 34%, rgba(224,13,66,0.34) 0%, rgba(161,5,43,0.12) 45%, rgba(5,6,8,0) 76%)',
                    }}
                />
                <div className="relative z-10 max-w-3xl mx-auto px-5 py-24 text-center">
                    <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08] text-white">
                        Open your BagooPH store.
                    </h2>
                    <p className="mt-4 text-sm sm:text-base text-white/60 max-w-md mx-auto">
                        Upload 1 valid ID, set your pickup address, and start shipping nationwide with 90% take-home.
                    </p>
                    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-white text-[#07080B] hover:bg-slate-100 text-[13px] font-semibold transition active:scale-[0.98]"
                        >
                            <span>Launch store free</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className="inline-flex items-center px-7 py-3 rounded-full bg-[#0D0F14]/80 hover:bg-[#151821] text-white text-[13px] font-medium transition shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)]"
                        >
                            Merchant sign in
                        </a>
                    </div>
                </div>

                <footer className="relative z-10 border-t border-white/10 py-8 px-5 sm:px-8 text-xs text-white/50">
                    <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                            <BagooLogo className="w-6 h-6" rounded="rounded-[6px]" />
                            <span className="font-bold text-white tracking-tight">
                                Bagoo<span className="text-[#E00D42]">PH</span>
                            </span>
                            <span>Seller Infrastructure</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-6">
                            <a href={getDomainUrl('buyer', '/')} className="hover:text-white transition">Marketplace</a>
                            <a href={getDomainUrl('courier', '/')} className="hover:text-white transition">Courier</a>
                            <a href={getDomainUrl('hub', '/')} className="hover:text-white transition">Logistics</a>
                            <a href={getDomainUrl('admin', '/')} className="hover:text-white transition">Admin</a>
                            <span>&copy; {new Date().getFullYear()}</span>
                        </div>
                    </div>
                </footer>
            </section>
        </div>
    );
}
