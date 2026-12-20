import React, { useState, useEffect, useMemo } from 'react';
import { Head, Link } from '@inertiajs/react';
import BagooLogo from '@/Components/BagooLogo';
import AsciiHorizonCanvas from '@/Components/Seller/AsciiHorizonCanvas';
import { getDomainUrl } from '@/utils/domain';
import {
    ArrowRight,
    ArrowUpRight,
    Check,
    ChevronDown,
    Package,
    Printer,
    ScanLine,
    Truck,
    Wallet,
    BarChart3,
    Layers,
    ShieldCheck,
} from 'lucide-react';

type CockpitTab = 'overview' | 'orders' | 'payouts';

interface CarouselProduct {
    id: string;
    name: string;
    category: string;
    price: number;
    weightKg: number;
    image: string;
}

const SHOWCASE_PRODUCTS: CarouselProduct[] = [
    {
        id: 'leather-bag',
        name: 'Handcrafted Artisan Leather Bag',
        category: 'Leathercraft',
        price: 2450,
        weightKg: 0.9,
        image: '/images/carousel/leather-bag.jpg',
    },
    {
        id: 'craft-coffee',
        name: 'Cordillera Single-Origin Roast',
        category: 'Specialty Coffee',
        price: 580,
        weightKg: 0.4,
        image: '/images/carousel/craft-coffee.jpg',
    },
    {
        id: 'ceramic-mug',
        name: 'Speckled Stoneware Ceramic Mug',
        category: 'Ceramics & Studio',
        price: 650,
        weightKg: 0.6,
        image: '/images/carousel/ceramic-mug.jpg',
    },
    {
        id: 'crossbody-sling',
        name: 'Technical Everyday Carry Sling',
        category: 'Bags & EDC',
        price: 1450,
        weightKg: 0.5,
        image: '/images/carousel/crossbody-sling.jpg',
    },
    {
        id: 'botanical-candle',
        name: 'Botanical Soy Wax Amber Candle',
        category: 'Apothecary',
        price: 480,
        weightKg: 0.45,
        image: '/images/carousel/botanical-candle.jpg',
    },
    {
        id: 'streetwear-tee',
        name: 'Heavyweight Washed Boxy Tee',
        category: 'Streetwear',
        price: 850,
        weightKg: 0.35,
        image: '/images/carousel/streetwear-tee.jpg',
    },
];

const RELAY_STEPS = [
    {
        id: 'pack',
        code: '01',
        title: 'Pack & Print A6 Waybill',
        short: 'Your Shop',
        status: 'READY_FOR_PICKUP',
        headline: 'Zero manual handwriting or carrier forms.',
        description:
            'When an order is accepted, Bagoo generates a unique waybill barcode and freezes the buyer route. Print on standard A6 thermal paper and tap Ready for Pickup.',
        details: [
            'Recipient street address & phone stay hidden until acceptance',
            'Billable weight computed from actual or volumetric (L x W x H / 3,500)',
            'Exact shipping quote locked at checkout so settings never rewrite past orders',
        ],
        icon: Printer,
    },
    {
        id: 'pickup',
        code: '02',
        title: 'Doorstep Rider Scan',
        short: 'Pickup Rider',
        status: 'PICKED_UP',
        headline: 'Assigned couriers come directly to your door.',
        description:
            'No branch queues. The assigned first-mile rider scans your actual waybill at handover, transferring custody with a timestamped digital receipt.',
        details: [
            'Real barcode scan required before status advances',
            'Immutable pickup custody trail visible in your Seller Portal',
            'Automatic pickup rider escalation if a slot stalls past 24 hours',
        ],
        icon: ScanLine,
    },
    {
        id: 'hub',
        code: '03',
        title: 'Automated Hub Relay',
        short: 'Bayan & Mother Hub',
        status: 'AT_SORTING_CENTER',
        headline: 'Smart routing skips hubs when it can.',
        description:
            'Same-area parcels use the direct local-hub bypass. Cross-region orders travel inside tamper-evident sealed Mother Bags with route verification at every hub.',
        details: [
            'Same Bayan Hub deliveries bypass the Mother Hub automatically',
            'Regional bags seal individually and scan atomically onto linehaul manifests',
            'Wrong-hub scans trigger an immediate misroute hold with recovery path',
        ],
        icon: Layers,
    },
    {
        id: 'cod',
        code: '04',
        title: 'Doorstep COD & Ledger',
        short: 'Buyer Handover',
        status: 'COMPLETED',
        headline: 'Verified proof releases your 90% earnings.',
        description:
            'Upon valid delivery photo proof and payment verification, the order completes automatically and releases your 90% product proceeds into your seller ledger.',
        details: [
            'Separate shipping pool keeps your merchandise margin transparent',
            'COD rider shifts cannot close until collected cash is remitted at the hub',
            'Wallet orders settle through the same prepaid double-entry journal',
        ],
        icon: Wallet,
    },
];

const FAQS = [
    {
        q: 'What do I need to open a store on BagooPH?',
        a: 'Just 1 valid ID (a Student ID for campus creators or any government-issued ID), basic contact info, and your pickup address. No DTI, SEC, or BIR paperwork is required to start.',
    },
    {
        q: 'How is the 10% platform commission calculated?',
        a: 'BagooPH takes a flat 10% commission strictly on product proceeds of completed orders. You keep 90%. Shipping is accounted for in a separate pool using a PHP 50 base (first 1 kg) plus PHP 20 per additional started kilogram.',
    },
    {
        q: 'When do I actually see my Cash on Delivery earnings?',
        a: 'Valid proof of delivery and payment verification complete the order automatically and release your 90% proceeds directly to your seller ledger. Riders must remit collected COD cash at the hub before closing their shift.',
    },
    {
        q: 'Do I have to drop off parcels at a courier branch?',
        a: 'No. Once packed with its A6 waybill, tap Ready for Pickup and an assigned rider collects directly from your home, dorm, or studio.',
    },
];

const DEMO_ORDERS = [
    { id: 'BGO-8841', item: 'Artisan Leather Bag', amount: 2450, state: 'OUT_FOR_DELIVERY', city: 'Biñan -> Makati' },
    { id: 'BGO-8839', item: 'Single-Origin Roast (2x)', amount: 1160, state: 'AT_SORTING_CENTER', city: 'Sta. Cruz -> Pasig' },
    { id: 'BGO-8834', item: 'Heavyweight Boxy Tee', amount: 850, state: 'COMPLETED', city: 'Calamba -> Laguna' },
];

const formatPHP = (value: number) =>
    `₱${Math.round(value).toLocaleString('en-PH')}`;

export default function SellerLanding() {
    const [scrolledPastHero, setScrolledPastHero] = useState(false);
    const [cockpitTab, setCockpitTab] = useState<CockpitTab>('overview');
    const [activeRelayIdx, setActiveRelayIdx] = useState(0);
    const [openFaq, setOpenFaq] = useState<number | null>(0);
    const [selectedProductId, setSelectedProductId] = useState<string>(SHOWCASE_PRODUCTS[0].id);

    // Interactive Economics Calculator state (real BagooPH v2 math)
    const [itemPrice, setItemPrice] = useState(1250);
    const [weightKg, setWeightKg] = useState(1.0);
    const [monthlyOrders, setMonthlyOrders] = useState(100);

    useEffect(() => {
        const onScroll = () => {
            setScrolledPastHero(window.scrollY > 560);
        };
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const economics = useMemo(() => {
        const sellerPerOrder = itemPrice * 0.9;
        const bagooFeePerOrder = itemPrice * 0.1;
        const extraKg = Math.max(0, Math.ceil(weightKg - 1));
        const shippingQuote = 50 + extraKg * 20;
        const monthlyTakeHome = sellerPerOrder * monthlyOrders;
        const legacyFee = itemPrice * 0.25;
        const monthlySavings = (legacyFee - bagooFeePerOrder) * monthlyOrders;
        return {
            sellerPerOrder,
            bagooFeePerOrder,
            shippingQuote,
            monthlyTakeHome,
            monthlySavings,
            extraKg,
        };
    }, [itemPrice, weightKg, monthlyOrders]);

    const activeRelay = RELAY_STEPS[activeRelayIdx];
    const ActiveRelayIcon = activeRelay.icon;

    return (
        <div className="min-h-screen bg-[#EEF0F4] text-[#111318] font-sans selection:bg-[#E00D42] selection:text-white antialiased">
            <Head>
                <title>BagooPH Seller — Merchant Infrastructure</title>
                <meta
                    name="description"
                    content="Sell on BagooPH with 10% flat commission, automated Philippine hub routing, thermal A6 waybills, and direct COD remittance."
                />
                <meta property="og:title" content="BagooPH Seller — Merchant Infrastructure" />
                <meta
                    property="og:description"
                    content="Sell on BagooPH with 10% flat commission, automated hub routing, and direct COD remittance."
                />
                <meta property="og:image" content="/bagoo.svg" />
                <meta property="og:type" content="website" />
            </Head>

            {/* ADAPTIVE FLOATING NAVIGATION */}
            <header className="fixed top-4 inset-x-0 z-50 px-4 pointer-events-none">
                <div
                    className={`pointer-events-auto max-w-5xl mx-auto rounded-full px-4 sm:px-5 py-2.5 flex items-center justify-between transition-all duration-300 backdrop-blur-xl ${
                        scrolledPastHero
                            ? 'bg-white/85 border border-white/80 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.18)] text-[#111318]'
                            : 'bg-[#0C0E14]/70 border border-white/10 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.6)] text-white'
                    }`}
                >
                    <Link href="/" className="flex items-center gap-2.5 group">
                        <BagooLogo className="w-7 h-7 transition-transform duration-200 group-hover:scale-105" rounded="rounded-lg" />
                        <div className="flex items-baseline gap-1 text-sm tracking-tight">
                            <span className="font-bold">Bagoo</span>
                            <span className="text-[#E00D42] font-black">PH</span>
                            <span
                                className={`hidden sm:inline text-[10px] font-semibold uppercase tracking-[0.16em] pl-1 ${
                                    scrolledPastHero ? 'text-slate-500' : 'text-white/50'
                                }`}
                            >
                                Seller
                            </span>
                        </div>
                    </Link>

                    <nav
                        className={`hidden md:flex items-center gap-7 text-xs font-medium tracking-wide ${
                            scrolledPastHero ? 'text-slate-600' : 'text-white/65'
                        }`}
                    >
                        <a href="#cockpit" className={scrolledPastHero ? 'hover:text-slate-950 transition' : 'hover:text-white transition'}>
                            Cockpit
                        </a>
                        <a href="#economics" className={scrolledPastHero ? 'hover:text-slate-950 transition' : 'hover:text-white transition'}>
                            Economics
                        </a>
                        <a href="#relay" className={scrolledPastHero ? 'hover:text-slate-950 transition' : 'hover:text-white transition'}>
                            Logistics Relay
                        </a>
                        <a href="#catalog" className={scrolledPastHero ? 'hover:text-slate-950 transition' : 'hover:text-white transition'}>
                            Merchants
                        </a>
                        <a href="#faq" className={scrolledPastHero ? 'hover:text-slate-950 transition' : 'hover:text-white transition'}>
                            FAQ
                        </a>
                    </nav>

                    <div className="flex items-center gap-2">
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className={`text-xs font-medium px-3 py-1.5 rounded-full transition ${
                                scrolledPastHero
                                    ? 'text-slate-700 hover:bg-slate-100'
                                    : 'text-white/80 hover:text-white hover:bg-white/10'
                            }`}
                        >
                            Sign in
                        </a>
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full bg-[#E00D42] hover:bg-[#C20836] text-white transition active:scale-[0.98] shadow-[0_6px_18px_-4px_rgba(224,13,66,0.55)]"
                        >
                            <span>Open store</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                    </div>
                </div>
            </header>

            {/* 1. OBSIDIAN HORIZON HERO STAGE WITH INTERACTIVE ASCII SHADER */}
            <section className="relative bg-[#07080B] text-white pt-28 sm:pt-36 pb-20 sm:pb-24 overflow-hidden">
                {/* Deep atmospheric crimson radial wash beneath the arc */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-[-140px] h-[560px]"
                    style={{
                        background:
                            'radial-gradient(ellipse 68% 55% at 50% 62%, rgba(224,13,66,0.34) 0%, rgba(161,5,43,0.14) 38%, rgba(7,8,11,0) 72%)',
                    }}
                />

                {/* Procedural interactive ASCII perspective horizon */}
                <div className="pointer-events-none absolute inset-0 opacity-90">
                    <AsciiHorizonCanvas />
                </div>

                {/* Top dark fade so headline reads sharply against canvas */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-[#07080B] via-[#07080B]/70 to-transparent"
                />

                <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 text-center">
                    <h1 className="text-[2.65rem] sm:text-6xl md:text-7xl lg:text-[5.15rem] font-extrabold tracking-[-0.04em] leading-[1.01] max-w-4xl mx-auto">
                        Sell like you run
                        <br />
                        <span className="bg-gradient-to-b from-white via-white to-white/60 bg-clip-text text-transparent">
                            your own courier.
                        </span>
                    </h1>

                    <p className="mt-6 text-base sm:text-lg text-white/65 max-w-xl mx-auto leading-relaxed font-normal">
                        Flat 10% commission. Automated Philippine hub routing. Direct cash on delivery remitted straight to your ledger.
                    </p>

                    <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-white text-[#0B0C10] hover:bg-slate-100 text-xs sm:text-sm font-bold tracking-tight transition active:scale-[0.98] shadow-[0_12px_32px_-8px_rgba(255,255,255,0.28)]"
                        >
                            <span>Launch your store</span>
                            <ArrowRight className="w-4 h-4" />
                        </a>
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] backdrop-blur-md text-white text-xs sm:text-sm font-medium transition"
                        >
                            <span>Merchant sign in</span>
                        </a>
                    </div>

                    <p className="mt-5 text-[11px] tracking-[0.08em] uppercase text-white/40 font-medium">
                        1 Valid ID to start · No DTI, SEC, or BIR required
                    </p>
                </div>

                {/* 2. SCULPTED INTERACTIVE SELLER COCKPIT EMERGING FROM THE HORIZON */}
                <div id="cockpit" className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 mt-14 sm:mt-16 scroll-mt-24">
                    <div className="rounded-[26px] p-2 bg-white/[0.07] border border-white/15 backdrop-blur-2xl shadow-[0_40px_90px_-24px_rgba(0,0,0,0.85),0_0_80px_-20px_rgba(224,13,66,0.28)]">
                        {/* Sculpted light tactile workspace inside dark bezel */}
                        <div className="rounded-[20px] bg-[#EEF0F4] text-[#111318] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                            {/* Cockpit Header & Tactile Rail Switcher */}
                            <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/70">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-[#111318] text-white flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(17,19,24,0.45)]">
                                        <BagooLogo className="w-5 h-5" rounded="rounded-md" />
                                    </div>
                                    <div className="text-left">
                                        <div className="text-sm font-bold tracking-tight text-slate-900">
                                            Seller Workspace
                                        </div>
                                        <div className="text-[11px] text-slate-500">
                                            Interactive preview · Live MNL-01 route model
                                        </div>
                                    </div>
                                </div>

                                <div
                                    role="tablist"
                                    aria-label="Cockpit preview tabs"
                                    className="inline-flex p-1 rounded-2xl bg-[#E3E7EE] shadow-[inset_0_2px_4px_rgba(15,23,42,0.08)]"
                                >
                                    {([
                                        { id: 'overview', label: 'Overview', icon: BarChart3 },
                                        { id: 'orders', label: 'Orders', icon: Package },
                                        { id: 'payouts', label: 'Payouts', icon: Wallet },
                                    ] as const).map((tab) => {
                                        const Icon = tab.icon;
                                        const active = cockpitTab === tab.id;
                                        return (
                                            <button
                                                key={tab.id}
                                                type="button"
                                                role="tab"
                                                aria-selected={active}
                                                onClick={() => setCockpitTab(tab.id)}
                                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                                                    active
                                                        ? 'bg-white text-slate-950 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.16)]'
                                                        : 'text-slate-500 hover:text-slate-800'
                                                }`}
                                            >
                                                <Icon className="w-3.5 h-3.5" />
                                                <span>{tab.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Cockpit Tab Body */}
                            <div className="p-4 sm:p-6 text-left">
                                {cockpitTab === 'overview' && (
                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                                        {/* Tactile KPI Column */}
                                        <div className="md:col-span-4 space-y-3">
                                            <div className="rounded-2xl bg-[#F8F9FB] p-5 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)]">
                                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                    Net Take-Home (90%)
                                                </div>
                                                <div className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums text-slate-950">
                                                    ₱12,645
                                                </div>
                                                <div className="mt-2 text-xs text-emerald-700 font-medium">
                                                    From ₱14,050 gross sales
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="rounded-2xl bg-[#F8F9FB] p-4 shadow-[0_8px_20px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)]">
                                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                                        Commission
                                                    </div>
                                                    <div className="mt-1.5 text-xl font-extrabold tabular-nums text-[#E00D42]">
                                                        10%
                                                    </div>
                                                    <div className="text-[11px] text-slate-500">Flat rate</div>
                                                </div>
                                                <div className="rounded-2xl bg-[#F8F9FB] p-4 shadow-[0_8px_20px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)]">
                                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                                        Active Parcels
                                                    </div>
                                                    <div className="mt-1.5 text-xl font-extrabold tabular-nums text-slate-900">
                                                        5
                                                    </div>
                                                    <div className="text-[11px] text-slate-500">Tracked live</div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Sculpted Activity Panel */}
                                        <div className="md:col-span-8 rounded-2xl bg-[#F8F9FB] p-5 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)] flex flex-col justify-between">
                                            <div className="flex items-center justify-between gap-2 mb-4">
                                                <div>
                                                    <div className="text-sm font-bold text-slate-900">Active Fulfillments</div>
                                                    <div className="text-xs text-slate-500">Real custody states from pickup to COD</div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setCockpitTab('orders')}
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#E00D42] hover:underline"
                                                >
                                                    <span>View all</span>
                                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                                </button>
                                            </div>

                                            <div className="space-y-2.5">
                                                {DEMO_ORDERS.map((order) => (
                                                    <div
                                                        key={order.id}
                                                        className="rounded-xl bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)]"
                                                    >
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-xs font-bold tabular-nums text-slate-900">{order.id}</span>
                                                                <span className="text-xs text-slate-600">{order.item}</span>
                                                            </div>
                                                            <div className="text-[11px] text-slate-500 mt-0.5">{order.city}</div>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="px-2.5 py-1 rounded-full bg-[#EEF0F4] text-[10px] font-semibold tracking-wide text-slate-700">
                                                                {order.state.replace(/_/g, ' ')}
                                                            </span>
                                                            <span className="text-xs font-bold tabular-nums text-slate-900">
                                                                {formatPHP(order.amount)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {cockpitTab === 'orders' && (
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                                        {DEMO_ORDERS.map((order) => (
                                            <div
                                                key={order.id}
                                                className="rounded-2xl bg-[#F8F9FB] p-5 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)] flex flex-col justify-between gap-4"
                                            >
                                                <div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-bold tabular-nums text-slate-900">{order.id}</span>
                                                        <span className="px-2 py-0.5 rounded-full bg-[#FCE7EA] text-[#A1052B] text-[10px] font-bold">
                                                            A6 Ready
                                                        </span>
                                                    </div>
                                                    <div className="mt-2 text-sm font-bold text-slate-900">{order.item}</div>
                                                    <div className="text-xs text-slate-500 mt-1">{order.city}</div>
                                                </div>
                                                <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between">
                                                    <span className="text-xs text-slate-500">
                                                        {order.state.replace(/_/g, ' ')}
                                                    </span>
                                                    <span className="text-sm font-extrabold tabular-nums text-slate-950">
                                                        {formatPHP(order.amount)}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {cockpitTab === 'payouts' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="rounded-2xl bg-[#F8F9FB] p-5 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)]">
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                Product Proceeds Split
                                            </div>
                                            <div className="mt-3 flex items-end justify-between">
                                                <div>
                                                    <div className="text-3xl font-extrabold tabular-nums text-slate-950">90%</div>
                                                    <div className="text-xs text-slate-600 mt-0.5">Released to Seller Ledger</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-xl font-bold tabular-nums text-[#E00D42]">10%</div>
                                                    <div className="text-xs text-slate-500 mt-0.5">Bagoo platform fee</div>
                                                </div>
                                            </div>
                                            <div className="mt-4 h-3 rounded-full bg-[#E3E7EE] overflow-hidden flex shadow-[inset_0_1px_3px_rgba(15,23,42,0.12)]">
                                                <div className="w-[90%] bg-[#111318] rounded-l-full" />
                                                <div className="w-[10%] bg-[#E00D42] rounded-r-full" />
                                            </div>
                                        </div>

                                        <div className="rounded-2xl bg-[#F8F9FB] p-5 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,1)] flex flex-col justify-between gap-3">
                                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                Separate Shipping Pool (v2)
                                            </div>
                                            <p className="text-xs text-slate-600 leading-relaxed">
                                                Shipping is never taken out of your merchandise revenue. Buyers pay the frozen carrier tariff (₱50 first kg + ₱20 per extra started kg).
                                            </p>
                                            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                                                <ShieldCheck className="w-4 h-4" />
                                                <span>COD reconciled before rider closes shift</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Smooth sculpted edge transition from obsidian to studio daylight */}
            <div className="bg-[#07080B] relative">
                <div className="h-10 sm:h-14 rounded-t-[2.25rem] sm:rounded-t-[3.5rem] bg-[#EEF0F4] shadow-[0_-18px_50px_-24px_rgba(224,13,66,0.22)]" />
            </div>

            {/* 3. INTERACTIVE ECONOMICS CALCULATOR (TACTILE DAYLIGHT) */}
            <section id="economics" className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-24">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                    <div className="lg:col-span-5 space-y-5">
                        <h2 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.06] text-slate-950">
                            Keep 90%.
                            <br />
                            <span className="text-slate-500">See every peso.</span>
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Drag your average item price and parcel weight to see your exact BagooPH payout and the separate v2 shipping tariff. No hidden campaign fees.
                        </p>

                        <div className="space-y-4 pt-2">
                            {/* Price Slider */}
                            <div className="rounded-2xl bg-[#F8F9FB] p-4 shadow-[0_10px_24px_-14px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)]">
                                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                                    <span className="text-slate-600">Item selling price</span>
                                    <span className="tabular-nums text-slate-950 text-sm">{formatPHP(itemPrice)}</span>
                                </div>
                                <input
                                    type="range"
                                    min={150}
                                    max={15000}
                                    step={50}
                                    value={itemPrice}
                                    onChange={(e) => setItemPrice(Number(e.target.value))}
                                    aria-label="Item selling price"
                                    className="w-full accent-[#E00D42] cursor-pointer"
                                />
                            </div>

                            {/* Weight Slider */}
                            <div className="rounded-2xl bg-[#F8F9FB] p-4 shadow-[0_10px_24px_-14px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)]">
                                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                                    <span className="text-slate-600">Parcel billable weight</span>
                                    <span className="tabular-nums text-slate-950 text-sm">{weightKg.toFixed(1)} kg</span>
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

                            {/* Monthly Order Chips */}
                            <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-xs font-semibold text-slate-600">Monthly orders</span>
                                <div className="inline-flex p-1 rounded-full bg-[#E3E7EE] shadow-[inset_0_2px_4px_rgba(15,23,42,0.08)]">
                                    {[25, 100, 300, 1000].map((count) => (
                                        <button
                                            key={count}
                                            type="button"
                                            onClick={() => setMonthlyOrders(count)}
                                            className={`px-3 py-1 rounded-full text-xs font-semibold tabular-nums transition ${
                                                monthlyOrders === count
                                                    ? 'bg-white text-slate-950 shadow-[0_4px_10px_-4px_rgba(15,23,42,0.2)]'
                                                    : 'text-slate-500 hover:text-slate-800'
                                            }`}
                                        >
                                            {count}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Sculpted Result Panel */}
                    <div className="lg:col-span-7">
                        <div className="rounded-[28px] bg-[#F8F9FB] p-6 sm:p-8 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,1)] space-y-6">
                            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200/80">
                                <div>
                                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                        Projected monthly take-home
                                    </div>
                                    <div className="mt-1.5 text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-slate-950">
                                        {formatPHP(economics.monthlyTakeHome)}
                                    </div>
                                </div>
                                <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#ECFDF3] text-emerald-800 text-xs font-bold tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                                    <span>+{formatPHP(economics.monthlySavings)} saved vs 25% fee</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                                <div className="rounded-2xl bg-white p-4 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.12)]">
                                    <div className="text-[11px] font-medium text-slate-500">You keep / order</div>
                                    <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-950">
                                        {formatPHP(economics.sellerPerOrder)}
                                    </div>
                                    <div className="text-[11px] font-semibold text-emerald-700 mt-1">90% product share</div>
                                </div>
                                <div className="rounded-2xl bg-white p-4 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.12)]">
                                    <div className="text-[11px] font-medium text-slate-500">Bagoo fee / order</div>
                                    <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#E00D42]">
                                        {formatPHP(economics.bagooFeePerOrder)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-1">10% flat rate</div>
                                </div>
                                <div className="rounded-2xl bg-white p-4 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.12)]">
                                    <div className="text-[11px] font-medium text-slate-500">Buyer shipping</div>
                                    <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
                                        {formatPHP(economics.shippingQuote)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-1">
                                        ₱50 base{economics.extraKg > 0 ? ` + ${economics.extraKg}x ₱20` : ' (<=1 kg)'}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2 pt-1">
                                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                                    <span>Share kept on every product sale</span>
                                    <span className="tabular-nums font-bold text-slate-900">Bagoo 90% vs typical 75%</span>
                                </div>
                                <div className="h-3 rounded-full bg-[#E3E7EE] overflow-hidden shadow-[inset_0_1px_3px_rgba(15,23,42,0.12)]">
                                    <div className="h-full w-[90%] rounded-full bg-gradient-to-r from-[#111318] to-[#E00D42] transition-all duration-500" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 4. CONNECTED LOGISTICS RELAY (TACTILE NODE TIMELINE) */}
            <section id="relay" className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-24">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                    <div>
                        <h2 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.035em] leading-[1.06] text-slate-950">
                            One continuous relay.
                        </h2>
                        <p className="mt-3 text-sm sm:text-base text-slate-600 max-w-lg">
                            Every parcel moves on actual barcode scans across Bayan Hubs, Mother Hubs, and doorstep riders. Select any node to inspect the rule.
                        </p>
                    </div>
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <Truck className="w-4 h-4 text-[#E00D42]" />
                        <span>Same-hub bypass + sealed Mother Bags</span>
                    </div>
                </div>

                {/* Connected Tactile Nodes */}
                <div className="relative grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
                    {RELAY_STEPS.map((step, idx) => {
                        const Icon = step.icon;
                        const active = idx === activeRelayIdx;
                        return (
                            <button
                                key={step.id}
                                type="button"
                                onClick={() => setActiveRelayIdx(idx)}
                                className={`text-left rounded-2xl p-4 sm:p-5 transition-all duration-200 ${
                                    active
                                        ? 'bg-[#111318] text-white shadow-[0_20px_40px_-16px_rgba(17,19,24,0.55)] -translate-y-0.5'
                                        : 'bg-[#F8F9FB] text-slate-900 shadow-[0_10px_24px_-14px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)] hover:bg-white'
                                }`}
                            >
                                <div className="flex items-center justify-between">
                                    <div
                                        className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                                            active ? 'bg-[#E00D42] text-white' : 'bg-[#EEF0F4] text-slate-700'
                                        }`}
                                    >
                                        <Icon className="w-4 h-4" />
                                    </div>
                                    <span className={`text-xs font-bold tabular-nums ${active ? 'text-white/50' : 'text-slate-400'}`}>
                                        {step.code}
                                    </span>
                                </div>
                                <div className="mt-4 text-sm font-bold tracking-tight">{step.short}</div>
                                <div className={`text-[11px] mt-0.5 ${active ? 'text-white/60' : 'text-slate-500'}`}>
                                    {step.status.replace(/_/g, ' ')}
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Active Relay Detail Card */}
                <div className="rounded-[28px] bg-[#F8F9FB] p-6 sm:p-8 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.2),inset_0_1px_0_rgba(255,255,255,1)] grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-6 space-y-3">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FCE7EA] text-[#A1052B] text-[11px] font-bold">
                            <ActiveRelayIcon className="w-3.5 h-3.5" />
                            <span>Step {activeRelay.code} · {activeRelay.short}</span>
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
                            {activeRelay.headline}
                        </h3>
                        <p className="text-sm text-slate-600 leading-relaxed">
                            {activeRelay.description}
                        </p>
                    </div>
                    <div className="md:col-span-6 space-y-2.5">
                        {activeRelay.details.map((line) => (
                            <div
                                key={line}
                                className="rounded-xl bg-white p-3.5 flex items-start gap-3 shadow-[0_4px_12px_-6px_rgba(15,23,42,0.1)]"
                            >
                                <span className="mt-0.5 w-5 h-5 rounded-full bg-[#ECFDF3] text-emerald-700 flex items-center justify-center shrink-0">
                                    <Check className="w-3 h-3" />
                                </span>
                                <span className="text-xs sm:text-sm text-slate-700 leading-snug">{line}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* 5. CURATED MERCHANT SHOWCASE (CLEAN PHOTOGRAPHY, NO RAINBOW BADGES) */}
            <section id="catalog" className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-24">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                    <div>
                        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950">
                            Built for real Philippine shops.
                        </h2>
                        <p className="mt-2 text-sm text-slate-600">
                            Independent makers, roasters, and apparel labels keep 90% of every completed sale.
                        </p>
                    </div>
                    <a
                        href={getDomainUrl('seller', '/register')}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E00D42] hover:underline"
                    >
                        <span>List your catalog</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {SHOWCASE_PRODUCTS.map((prod) => {
                        const selected = selectedProductId === prod.id;
                        const keep = prod.price * 0.9;
                        return (
                            <button
                                key={prod.id}
                                type="button"
                                onClick={() => setSelectedProductId(prod.id)}
                                className={`group text-left rounded-[22px] p-2 transition-all duration-300 ${
                                    selected
                                        ? 'bg-[#111318] shadow-[0_24px_48px_-20px_rgba(17,19,24,0.5)] -translate-y-0.5'
                                        : 'bg-[#F8F9FB] shadow-[0_12px_28px_-16px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,1)] hover:-translate-y-0.5'
                                }`}
                            >
                                <div className="relative aspect-[4/3] rounded-[16px] overflow-hidden bg-slate-200">
                                    <img
                                        src={prod.image}
                                        alt={prod.name}
                                        loading="lazy"
                                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-[10px] font-semibold tracking-wide text-white">
                                        {prod.category}
                                    </span>
                                </div>
                                <div className="px-2.5 pt-3.5 pb-2">
                                    <div className={`text-sm font-bold tracking-tight ${selected ? 'text-white' : 'text-slate-900'}`}>
                                        {prod.name}
                                    </div>
                                    <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                                        <span className={selected ? 'text-white/60' : 'text-slate-500'}>
                                            Sell {formatPHP(prod.price)}
                                        </span>
                                        <span className={`font-bold ${selected ? 'text-[#FF7A99]' : 'text-[#E00D42]'}`}>
                                            Keep {formatPHP(keep)}
                                        </span>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* 6. FAQ ACCORDION */}
            <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-24">
                <div className="text-center mb-10">
                    <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950">
                        Common questions.
                    </h2>
                </div>
                <div className="space-y-3">
                    {FAQS.map((faq, idx) => {
                        const isOpen = openFaq === idx;
                        return (
                            <div
                                key={faq.q}
                                className="rounded-2xl bg-[#F8F9FB] shadow-[0_10px_24px_-16px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)] overflow-hidden"
                            >
                                <button
                                    type="button"
                                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                                    className="w-full px-5 sm:px-6 py-4.5 text-left flex items-center justify-between gap-4"
                                >
                                    <span className="text-sm sm:text-base font-bold text-slate-900">{faq.q}</span>
                                    <ChevronDown
                                        className={`w-4 h-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                                            isOpen ? 'rotate-180 text-[#E00D42]' : ''
                                        }`}
                                    />
                                </button>
                                {isOpen && (
                                    <div className="px-5 sm:px-6 pb-5 text-sm text-slate-600 leading-relaxed">
                                        {faq.a}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* 7. CLOSING OBSIDIAN HORIZON CTA + FOOTER */}
            <section className="relative bg-[#07080B] text-white overflow-hidden">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-[-120px] h-[420px]"
                    style={{
                        background:
                            'radial-gradient(ellipse 60% 55% at 50% 35%, rgba(224,13,66,0.28) 0%, rgba(161,5,43,0.1) 42%, rgba(7,8,11,0) 74%)',
                    }}
                />
                <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-20 sm:py-28 text-center">
                    <h2 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-[-0.04em] leading-[1.04]">
                        Ready to open your shop?
                    </h2>
                    <p className="mt-4 text-sm sm:text-base text-white/60 max-w-md mx-auto">
                        Submit 1 valid ID, configure your pickup address, and start dispatching orders with 90% take-home.
                    </p>
                    <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-[#E00D42] hover:bg-[#C20836] text-white text-xs sm:text-sm font-bold transition active:scale-[0.98] shadow-[0_12px_32px_-8px_rgba(224,13,66,0.6)]"
                        >
                            <span>Open store free</span>
                            <ArrowRight className="w-4 h-4" />
                        </a>
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-7 py-3.5 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] text-white text-xs sm:text-sm font-medium transition"
                        >
                            Merchant sign in
                        </a>
                    </div>
                </div>

                <footer className="relative z-10 border-t border-white/10 py-8 px-4 sm:px-6 text-xs text-white/50">
                    <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                            <BagooLogo className="w-6 h-6" rounded="rounded-md" />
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
