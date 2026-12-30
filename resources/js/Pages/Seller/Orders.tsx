import OrderCancellationFeedback from '@/Components/OrderCancellationFeedback';
import OrderCancellationReview from '@/Components/OrderCancellationReview';
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import WaybillCamera from '@/Components/WaybillCamera';
import ShippingCalculation from '@/Components/ShippingCalculation';
import WaybillCodes from '@/Components/WaybillCodes';
import OrderRecipientSummary from '@/Components/OrderRecipientSummary';
import { Head, Link, router } from '@inertiajs/react';
import PortalLink from '@/Components/PortalLink';
import useResolvedPage from '@/hooks/useResolvedPage';
import useBodyScrollLock from '@/hooks/useBodyScrollLock';
import DashboardLayout from '@/Layouts/DashboardLayout';
import OrderTrackingPanel, { OrderTrackingStatus } from '@/Components/OrderTrackingPanel';
import { declaredParcelWeight } from '@/utils/declaredParcelWeight';
import { currentOrderSelection } from '@/utils/orderTracking';
import { sellerOrderStages } from '@/utils/orderWorkspace';
import { Order, OrderItem, PaginatedData, Shop, User } from '@/types';
import { 
    Package, 
    Truck, 
    Clock, 
    CheckCircle2, 
    Printer, 
    Box, 
    ArrowRight, 
    MapPin, 
    Phone, 
    User as UserIcon, 
    X, 
    Search, 
    ShieldCheck, 
    Check, 
    ChevronRight, 
    FileText, 
    AlertCircle, 
    Copy, 
    Ban, 
    DollarSign, 
    Info, 
    Layers,
    MessageSquare,
    Send,
    Loader2,
    QrCode,
    ExternalLink
} from 'lucide-react';

interface Props {
    orders: PaginatedData<Order>;
    shop: Shop;
    shopEligible: boolean;
    returnReceiptToken: string;
    currentStatus: string;
    counts: Record<string, number>;
    cancellationReasons: string[];
    batchLimit: number;
    filters?: { search: string; from: string; to: string };
}

export default function SellerOrders({ orders, shop, shopEligible, returnReceiptToken, currentStatus = 'all', counts, cancellationReasons, batchLimit, filters = { search: '', from: '', to: '' } }: Props) {
    useResolvedPage(orders.current_page);
    const [waybillSelection, setSelectedOrderForWaybill] = useState<any | null>(null);
    const [qrSelection, setSelectedOrderForQr] = useState<any | null>(null);
    const [packSelection, setOrderToAcceptAndPack] = useState<any | null>(null);
    const [detailSelection, setSelectedOrderForDetails] = useState<any | null>(null);
    const [cancelSelection, setOrderToCancel] = useState<any | null>(null);
    const [cancelReason, setCancelReason] = useState(cancellationReasons[0]);
    const [cancelNotes, setCancelNotes] = useState('');
    const [chatOrder, setChatOrder] = useState<any | null>(null);
    const [chatMessage, setChatMessage] = useState('');
    const [chatSent, setChatSent] = useState(false);
    const [chatError, setChatError] = useState('');
    const [chatHistory, setChatHistory] = useState<any[]>([]);
    const [chatLoading, setChatLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState(filters.search);
    const [dateFrom, setDateFrom] = useState(filters.from);
    const [dateTo, setDateTo] = useState(filters.to);
    useEffect(() => { setSearchQuery(filters.search); setDateFrom(filters.from); setDateTo(filters.to); }, [filters.search, filters.from, filters.to]);
    const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
    const [copiedTracking, setCopiedTracking] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [actionError, setActionError] = useState('');
    const writePending = useRef(false);
    const saved = (page: any) => !page.props.flash?.error;
    const copySequence = useRef(0);

    const [returnSelection, setReturnOrder] = useState<any | null>(null);
    const [returnBarcode, setReturnBarcode] = useState('');
    const [returnNotes, setReturnNotes] = useState('');
    const [returnErrors, setReturnErrors] = useState<Record<string, string>>({});
    useBodyScrollLock(Boolean(waybillSelection || qrSelection || packSelection || detailSelection || cancelSelection || chatOrder || returnSelection));

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || isSubmitting) return;
            if (waybillSelection) setSelectedOrderForWaybill(null);
            else if (qrSelection) setSelectedOrderForQr(null);
            else if (packSelection) setOrderToAcceptAndPack(null);
            else if (detailSelection) setSelectedOrderForDetails(null);
            else if (cancelSelection) setOrderToCancel(null);
            else if (chatOrder) setChatOrder(null);
            else if (returnSelection) setReturnOrder(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [waybillSelection, qrSelection, packSelection, detailSelection, cancelSelection, chatOrder, returnSelection, isSubmitting]);
    const returnPending = useRef(false);
    const receiveReturn = (event: React.FormEvent) => {
        event.preventDefault();
        if (!returnOrder?.delivery || returnPending.current || refreshPending.current) return;
        returnPending.current = true;
        setIsSubmitting(true);
        setReturnErrors({});
        router.post(route('seller.orders.return-receipt', returnOrder.id), {
            barcode: returnBarcode, notes: returnNotes, route_reference: returnOrder.delivery.return_route_reference,
            request_token: returnReceiptToken,
        }, { preserveScroll: true, onError: setReturnErrors,
            onSuccess: () => { setReturnOrder(null); setReturnBarcode(''); setReturnNotes(''); },
            onFinish: () => { returnPending.current = false; setIsSubmitting(false); } });
    };

    const items = orders.data.map(order => ({
        ...order.items?.[0], id: order.id, order_id: order.id, order,
        quantity: (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
        subtotal: (order.items ?? []).reduce((sum, item) => sum + Number(item.subtotal), 0),
    }));
    const waybillItem = currentOrderSelection(items, waybillSelection);
    const selectedOrderForWaybill = waybillItem?.order.can_print_waybill ? waybillItem : null;
    const qrItem = currentOrderSelection(items, qrSelection);
    const selectedOrderForQr = qrItem?.order.can_print_waybill ? qrItem : null;
    const activeQrOrder = useRef<number | null>(null);
    activeQrOrder.current = selectedOrderForQr?.order_id ?? null;
    const selectedOrderForDetails = currentOrderSelection(items, detailSelection);
    const packItem = currentOrderSelection(items, packSelection);
    const orderToAcceptAndPack = packItem && (packItem.order.can_accept_and_pack || packItem.order.can_pack) ? packItem : null;
    const cancelItem = currentOrderSelection(items, cancelSelection);
    const orderToCancel = cancelItem?.order.can_cancel ? cancelItem : null;
    const returnItem = currentOrderSelection(orders.data, returnSelection);
    const returnOrder = returnItem?.delivery?.return_ready_for_receipt ? returnItem : null;
    useEffect(() => {
        if (detailSelection && !selectedOrderForDetails) setSelectedOrderForDetails(null);
        if (waybillSelection && !selectedOrderForWaybill) setSelectedOrderForWaybill(null);
        if (qrSelection && !selectedOrderForQr) setSelectedOrderForQr(null);
        if (packSelection && !orderToAcceptAndPack) setOrderToAcceptAndPack(null);
        if (cancelSelection && !orderToCancel) setOrderToCancel(null);
        if (returnSelection && !returnOrder) setReturnOrder(null);
    }, [orders.data]);
    const [trackingRefreshing, setTrackingRefreshing] = useState(false);
    const refreshPending = useRef(false);
    const refreshTracking = () => {
        if (refreshPending.current || writePending.current || returnPending.current) return;
        refreshPending.current = true; setTrackingRefreshing(true); setActionError('');
        router.reload({ only: ['orders', 'counts', 'filters', 'currentStatus', 'shopEligible', 'returnReceiptToken', 'sidebarAttention', 'flash'],
            onError: errors => setActionError(Object.values(errors).join(' ') || 'Tracking could not refresh. Try again.'),
            onFinish: () => { refreshPending.current = false; setTrackingRefreshing(false); },
        });
    };
    const [isTabLoading, setIsTabLoading] = useState(false);
    useEffect(() => { setSelectedOrderIds([]); }, [currentStatus, orders.current_page]);

    // Animated sliding tab state
    const [activeTab, setActiveTab] = useState(currentStatus || 'all');
    const tabRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
    const [indicatorStyle, setIndicatorStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

    const tabConfig = sellerOrderStages.map(stage => ({ key: stage.id, label: stage.label, count: counts[stage.id] ?? 0 }));

    useEffect(() => {
        setActiveTab(currentStatus || 'all');
    }, [currentStatus]);

    const updateIndicator = () => {
        const el = tabRefs.current[activeTab];
        if (el) {
            setIndicatorStyle({
                left: el.offsetLeft,
                width: el.offsetWidth,
            });
        }
    };

    useLayoutEffect(() => {
        updateIndicator();
    }, [activeTab, counts]);

    useEffect(() => {
        window.addEventListener('resize', updateIndicator);
        return () => window.removeEventListener('resize', updateIndicator);
    }, [activeTab]);

    useEffect(() => {
        if (selectedOrderForWaybill || orderToAcceptAndPack || selectedOrderForDetails || orderToCancel || chatOrder) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [selectedOrderForWaybill, orderToAcceptAndPack, selectedOrderForDetails, orderToCancel, chatOrder]);

    const formatPrice = (val: string | number | undefined | null) => {
        const num = Number(val || 0);
        return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(num);
    };

    const handleTabClick = (statusKey: string) => {
        if (isSubmitting || isTabLoading) return;
        if (statusKey === activeTab && !isTabLoading) return;
        setActiveTab(statusKey);
        setIsTabLoading(true);
        setSelectedOrderIds([]); setActionError('');
        const url = new URL(window.location.href);
        if (statusKey === 'all') {
            url.searchParams.delete('status');
        } else {
            url.searchParams.set('status', statusKey);
        }
        url.searchParams.delete('page');

        router.get(url.pathname + url.search, {}, {
            preserveState: true,
            preserveScroll: true,
            only: ['orders', 'counts', 'filters', 'currentStatus', 'shopEligible', 'returnReceiptToken', 'sidebarAttention', 'flash'],
            onError: errors => { setActionError(Object.values(errors).join(' ')); setActiveTab(currentStatus); },
            onStart: () => setIsTabLoading(true),
            onFinish: () => setIsTabLoading(false),
        });
    };

    const runOrderAction = (name: string, orderId: number) => {
        if (!shopEligible || writePending.current || refreshPending.current) return;
        writePending.current = true; setIsSubmitting(true); setActionError('');
        router.post(route(name, orderId), {}, { preserveScroll: true,
            onError: errors => setActionError(Object.values(errors).join(' ')),
            onSuccess: page => { if (saved(page)) { setOrderToAcceptAndPack(null); setSelectedOrderIds(ids => ids.filter(id => id !== orderId)); } },
            onFinish: () => { writePending.current = false; setIsSubmitting(false); },
        });
    };
    const handlePackOrder = (orderId: number) => runOrderAction('seller.orders.pack', orderId);
    const handleAcceptAndPack = (orderId: number) => runOrderAction('seller.orders.acceptAndPack', orderId);
    const handleSchedulePickup = (orderId: number) => runOrderAction('seller.orders.ready', orderId);

    const handleBatchSchedulePickup = () => {
        if (!shopEligible || !selectedOrderIds.length || writePending.current || refreshPending.current) return;
        writePending.current = true; setIsSubmitting(true); setActionError('');
        router.post(route('seller.orders.batchReady'), { order_ids: selectedOrderIds }, { preserveScroll: true,
            onError: errors => setActionError(Object.values(errors).join(' ')),
            onSuccess: page => { if (saved(page)) setSelectedOrderIds([]); },
            onFinish: () => { writePending.current = false; setIsSubmitting(false); },
        });
    };

    const handleConfirmCancel = (event: React.FormEvent) => {
        event.preventDefault();
        if (!orderToCancel || !shopEligible || writePending.current || refreshPending.current) return;
        writePending.current = true; setIsSubmitting(true); setActionError('');
        router.post(route('seller.orders.cancel', orderToCancel.order_id), { reason: cancelReason, notes: cancelNotes }, { preserveScroll: true,
            onError: errors => setActionError(Object.values(errors).join(' ')),
            onSuccess: page => { if (saved(page)) { setOrderToCancel(null); setCancelNotes(''); } },
            onFinish: () => { writePending.current = false; setIsSubmitting(false); },
        });
    };

    useEffect(() => {
        const buyerId = chatOrder?.order?.buyer_id;
        if (!buyerId || typeof window === 'undefined' || typeof window.fetch !== 'function') {
            setChatHistory([]);
            return;
        }
        let cancelled = false;
        setChatLoading(true);
        window.fetch(`/chat/messages/${buyerId}`, {
            headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            credentials: 'same-origin',
        })
            .then(res => (res.ok ? res.json() : null))
            .then(data => {
                if (!cancelled && data && Array.isArray(data.messages)) {
                    setChatHistory(data.messages);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setChatLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [chatOrder?.order?.buyer_id]);

    const handleSendQuickChat = (e: React.FormEvent) => {
        e.preventDefault();
        if (!chatOrder || !chatMessage.trim()) return;
        const trimmed = chatMessage.trim();
        setIsSubmitting(true);
        setChatError('');
        router.post('/messages', {
            receiver_id: chatOrder.order?.buyer_id,
            order_id: chatOrder.order?.id,
            product_id: chatOrder.product_id,
            shop_id: shop.id,
            message: trimmed,
        }, {
            preserveScroll: true,
            preserveState: true,
            onError: errors => {
                setChatError(Object.values(errors).join(' ') || 'Unable to send message right now. Please try again.');
            },
            onSuccess: () => {
                setChatSent(true);
                setChatHistory(prev => [
                    ...prev,
                    {
                        id: Date.now(),
                        sender_id: shop.user_id,
                        receiver_id: chatOrder.order?.buyer_id,
                        order_id: chatOrder.order?.id,
                        message: trimmed,
                        created_at: new Date().toISOString(),
                    },
                ]);
                setChatMessage('');
                setTimeout(() => {
                    setChatSent(false);
                }, 2500);
            },
            onFinish: () => setIsSubmitting(false),
        });
    };

    const copyToClipboard = async (text: string): Promise<boolean> => {
        const sequence = ++copySequence.current;
        const qrOrderId = activeQrOrder.current;
        const isCurrent = () => sequence === copySequence.current && activeQrOrder.current === qrOrderId;
        setActionError(''); setCopiedTracking(null);
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(text);
            if (!isCurrent()) return false;
            setCopiedTracking(text);
            setTimeout(() => { if (sequence === copySequence.current) setCopiedTracking(null); }, 2000);
            return true;
        } catch {
            if (!isCurrent()) return false;
            setActionError('The tracking code could not be copied. Select and copy the displayed code instead.');
            return false;
        }
    };

    const toggleSelectOrder = (orderId: number) => {
        if (isSubmitting) return;
        if (!selectedOrderIds.includes(orderId) && selectedOrderIds.length >= batchLimit) { setActionError(`Select at most ${batchLimit} orders.`); return; }
        setSelectedOrderIds(prev => 
            prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]
        );
    };

    const renderCustomerInsight = (buyer?: any, isCompact: boolean = false) => {
        if (!buyer) return null;
        const totalOrders = buyer.orders_count ?? 1;
        const completedOrders = buyer.completed_orders_count ?? 0;
        const isRepeat = totalOrders > 1;

        if (isCompact) {
            return isRepeat ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-sans font-bold">
                    Repeat ({totalOrders})
                </span>
            ) : (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-sans">
                    New Buyer
                </span>
            );
        }

        return (
            <div className="flex items-center gap-1.5 flex-wrap">
                {isRepeat ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold font-sans">
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        <span>Repeat Buyer ({totalOrders} Orders)</span>
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold font-sans">
                        <UserIcon className="w-3 h-3 text-blue-600" />
                        <span>First-time Buyer</span>
                    </span>
                )}
                {completedOrders > 0 && (
                    <span className="text-[10px] text-slate-500 font-sans">
                        • {completedOrders} Completed
                    </span>
                )}
                {buyer.kyc_status === 'approved' && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[9px] font-sans font-semibold">
                        <Check className="w-2.5 h-2.5 text-emerald-600" />
                        <span>ID Verified</span>
                    </span>
                )}
            </div>
        );
    };

    const filteredItems = items;
    const filterOrders = (event?: React.FormEvent, clear = false) => {
        event?.preventDefault();
        if (isSubmitting || isTabLoading) return;
        const url = new URL(window.location.href);
        for (const [key, value] of Object.entries(clear ? { search: '', from: '', to: '' } : { search: searchQuery.trim(), from: dateFrom, to: dateTo })) {
            if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
        }
        url.searchParams.delete('page');
        setActionError(''); setSelectedOrderIds([]); setIsTabLoading(true);
        router.get(url.pathname + url.search, {}, {
            preserveState: true, preserveScroll: true,
            only: ['orders', 'counts', 'filters', 'currentStatus', 'shopEligible', 'returnReceiptToken', 'sidebarAttention', 'flash'],
            onError: errors => setActionError(Object.values(errors).join(' ')),
            onFinish: () => setIsTabLoading(false),
        });
    };

    return (
        <DashboardLayout
            title="Orders & Fulfillment"
            subtitle="Review customer orders, print thermal waybills, and dispatch parcels."
        >
            <Head title="Orders — BagooPH Seller" />

            <div className="space-y-5 font-sans">
                {!shopEligible && <p className="rounded-lg border border-slate-300 bg-white p-4 text-sm text-slate-700">Viewing owned orders for {shop.name}. This shop cannot accept new work. Fulfillment exceptions need Platform Admin review; existing orders and history are preserved.</p>}
                
                {/* 1. STATUS FILTER TABS STRIP */}
                <div className="relative bg-white rounded-2xl p-1.5 border border-slate-200/90 shadow-2xs flex flex-wrap items-center gap-1.5 font-sans text-xs">
                    {tabConfig.map(tab => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                ref={el => tabRefs.current[tab.key] = el}
                                type="button"
                                disabled={isSubmitting || isTabLoading}
                                onClick={() => handleTabClick(tab.key)}
                                className={`relative z-10 py-2 px-3 rounded-xl font-bold transition-colors duration-200 text-center whitespace-nowrap flex items-center justify-center gap-1.5 text-xs cursor-pointer ${
                                    isActive 
                                        ? 'bg-[#E00D42] text-white shadow-xs' 
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/80'
                                }`}
                            >
                                <span>{tab.label}</span>
                                {tab.count > 0 && (
                                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-sans font-bold leading-none transition-colors duration-200 ${
                                        isActive ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                                    }`}>
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* 2. SEARCH & BATCH TOOLBAR */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 font-sans">
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                        <div className="flex items-center gap-2 text-xs text-slate-500 font-sans">
                            <Package className="w-4 h-4 text-slate-400" />
                            <span>Showing <strong>{filteredItems.length}</strong> of {orders.total} orders</span>
                            <button type="button" disabled={trackingRefreshing || isSubmitting || isTabLoading} onClick={refreshTracking} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{trackingRefreshing ? 'Refreshing…' : 'Refresh tracking'}</button>
                        </div>

                        {/* Bulk Action Button if items selected */}
                        {selectedOrderIds.length > 0 && (
                            <button
                                type="button"
                                onClick={handleBatchSchedulePickup}
                                disabled={isSubmitting || !shopEligible}
                                className="px-3 py-1.5 border border-line-300 bg-white hover:bg-surface-100 text-ink-900 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer font-sans"
                            >
                                <Truck className="w-3.5 h-3.5" />
                                <span>Mark ready ({selectedOrderIds.length})</span>
                            </button>
                        )}
                    </div>

                    <form onSubmit={filterOrders} className="flex w-full flex-wrap items-end gap-2 text-xs sm:w-auto">
                        <label className="min-w-48 flex-1 space-y-1 font-semibold text-slate-600">
                            <span>Search orders</span>
                            <span className="relative block">
                                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                <input type="search" maxLength={100} value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Order, item, buyer or tracking" className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-[#E00D42] focus:ring-[#E00D42]" />
                            </span>
                        </label>
                        <label className="space-y-1 font-semibold text-slate-600">From<input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="block rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-xs focus:border-[#E00D42] focus:ring-[#E00D42]" /></label>
                        <label className="space-y-1 font-semibold text-slate-600">To<input type="date" min={dateFrom || undefined} value={dateTo} onChange={e => setDateTo(e.target.value)} className="block rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-xs focus:border-[#E00D42] focus:ring-[#E00D42]" /></label>
                        <button disabled={isSubmitting || isTabLoading} className="rounded-xl bg-[#E00D42] px-3 py-2 font-bold text-white disabled:opacity-50">Apply</button>
                        {(filters.search || filters.from || filters.to) && <button type="button" disabled={isSubmitting || isTabLoading} onClick={() => filterOrders(undefined, true)} className="rounded-xl border border-slate-300 px-3 py-2 text-slate-700 disabled:opacity-50">Clear</button>}
                    </form>
                </div>

                {actionError && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">{actionError}</p>}

                {/* 3. ORDERS LIST */}
                {isTabLoading ? (
                    <div className="space-y-3 font-sans">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 animate-pulse space-y-3">
                                <div className="flex justify-between items-center pb-2.5 border-b border-slate-100">
                                    <div className="h-4 w-36 bg-slate-200 rounded" />
                                    <div className="h-5 w-20 bg-slate-200 rounded-full" />
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3.5 flex-1">
                                        <div className="w-14 h-14 bg-slate-200 rounded-xl shrink-0" />
                                        <div className="space-y-2 flex-1">
                                            <div className="h-4 w-1/2 bg-slate-200 rounded" />
                                            <div className="h-3 w-1/4 bg-slate-100 rounded" />
                                        </div>
                                    </div>
                                    <div className="h-9 w-28 bg-slate-200 rounded-xl shrink-0" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-2xs space-y-3 font-sans">
                        <Package className="w-12 h-12 text-slate-300 mx-auto" />
                        <h4 className="text-base font-bold text-slate-800">No orders found in this category</h4>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                            Customer orders and logistics requests will appear here in real time.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3 font-sans">
                        {filteredItems.map((item) => {
                            const orderStatus = item.order?.status || 'pending';
                            const isSelected = selectedOrderIds.includes(item.order_id);
                            const needsAcceptance = Boolean(item.order.can_accept_and_pack);
                            const needsPacking = Boolean(item.order.can_pack);
                            const needsReadyForPickup = Boolean(item.order.can_mark_ready);
                            const canBatchReady = needsReadyForPickup;
                            const canCancel = Boolean(item.order.can_cancel);
                            const needsSellerAction = needsAcceptance || needsPacking || needsReadyForPickup;
                            const grossPrice = item.subtotal;
                            const platformFee = grossPrice * 0.10;
                            const netSettlement = grossPrice - platformFee;

                            return (
                                <div
                                    key={item.id}
                                    data-order-id={item.order_id}
                                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 font-sans ${
                                        needsSellerAction
                                            ? 'bg-rose-50/15 border-rose-200/80 border-l-[3px] border-l-[#E00D42] shadow-2xs'
                                            : 'bg-white border-slate-200/90 shadow-2xs'
                                    }`}
                                >
                                    {item.order.handover_hold && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><p>Handover hold: complete supervised recovery before ordinary order work continues.</p><Link href="/handover-issues" className="font-semibold underline underline-offset-4">Open recovery</Link></div>}
                                    {/* Order Top Bar */}
                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-2.5 border-b border-slate-100 text-xs">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {canBatchReady && (
                                                <input
                                                    type="checkbox"
                                                    disabled={isSubmitting || !shopEligible}
                                                    checked={isSelected}
                                                    onChange={() => toggleSelectOrder(item.order_id)}
                                                    className="w-4 h-4 text-[#E00D42] rounded border-slate-300 focus:ring-[#E00D42] cursor-pointer"
                                                />
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setSelectedOrderForDetails(item)}
                                                className="font-bold text-slate-900 font-sans text-sm hover:text-[#E00D42] hover:underline transition cursor-pointer"
                                                title="View order details and history"
                                            >
                                                #{item.order?.order_number}
                                            </button>
                                            <span className="text-slate-400 font-sans text-[11px]">
                                                • {item.order?.created_at ? new Date(item.order.created_at).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' }) : 'Today'}
                                            </span>
                                            <span className="text-slate-300">•</span>
                                            <div className="flex items-center gap-1.5 text-xs text-slate-600">
                                                <span>Buyer: <strong className="text-slate-800">{item.order?.recipient_name || item.order?.buyer?.name || 'Customer'}</strong></span>
                                                {renderCustomerInsight(item.order?.buyer, true)}
                                                {item.order?.buyer_id && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const recipient = item.order?.recipient_name || item.order?.buyer?.name || 'Customer';
                                                            const isCancelled = item.order?.status === 'cancelled';
                                                            setChatOrder(item);
                                                            setChatMessage(
                                                                isCancelled
                                                                    ? `Hello ${recipient}! We noticed your order #${item.order?.order_number} was cancelled. Let us know if you had any questions or need assistance reordering.`
                                                                    : `Hello ${recipient}! We are preparing your order #${item.order?.order_number}.`
                                                            );
                                                            setChatSent(false);
                                                            setChatError('');
                                                        }}
                                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[#E00D42] hover:bg-rose-50 border border-transparent hover:border-rose-200 text-[11px] font-sans font-bold transition cursor-pointer ml-0.5"
                                                        title="1-Click Customer Chat"
                                                    >
                                                        <MessageSquare className="w-3 h-3" />
                                                        <span>Chat</span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                                            {item.order?.tracking?.dispatch_delay_label && (
                                                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                                                    {item.order.tracking.dispatch_delay_label}
                                                </span>
                                            )}
                                            {item.order?.tracking?.eta?.label && (
                                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                                                    ETA: {item.order.tracking.eta.label}
                                                </span>
                                            )}
                                            {<OrderTrackingStatus tracking={item.order?.tracking} />}
                                        </div>
                                    </div>

                                    {/* Order Body Details */}
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1 space-y-3">
                                            {item.order.items?.map(line => <div key={line.id} className="flex items-center gap-3.5">
                                                <img src={line.product?.featured_image || ''} alt="" className="h-14 w-14 shrink-0 rounded-xl border border-slate-300 bg-slate-100 object-cover" />
                                                <div className="min-w-0 space-y-1">
                                                    <h4 className="text-sm font-bold text-slate-900">{line.product?.name || 'Purchased item'}</h4>
                                                    {(line.color || line.size) && <p className="text-xs text-slate-500">Variant: {[line.color, line.size].filter(Boolean).join(' / ')}</p>}
                                                    <p className="text-xs text-slate-600">Qty {line.quantity} · {formatPrice(line.subtotal)}</p>
                                                </div>
                                            </div>)}
                                            <p className="text-xs text-slate-600">{item.quantity} {item.quantity === 1 ? 'unit' : 'units'} · Product subtotal: <strong className="text-slate-900">{formatPrice(grossPrice)}</strong>{!item.order.has_mixed_shops && <span className="ml-3 inline-block text-emerald-700 font-semibold">Estimated seller share: {formatPrice(netSettlement)}</span>}</p>
                                            {item.order.tracking?.failure && (
                                                <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 space-y-1">
                                                    <p className="font-bold">Attempt {item.order.tracking.failure.attempt_number} failed: {item.order.tracking.failure.reason}</p>
                                                    <p className="text-amber-900">
                                                        {item.order.tracking.failure.retry_at
                                                            ? `Approved retry: ${new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }).format(new Date(item.order.tracking.failure.retry_at))} PHT`
                                                            : 'Awaiting hub retry scheduling.'}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={() => setChatOrder(item)}
                                                        className="inline-flex items-center gap-1 font-bold text-[#C20836] underline underline-offset-2 hover:text-[#E00D42]"
                                                    >
                                                        Message buyer
                                                    </button>
                                                </div>
                                            )}
                                            {item.order.has_mixed_shops && <p className="text-xs font-semibold text-amber-700">Mixed-shop legacy order. Your items remain visible in read-only history; fulfillment actions require review.</p>}
                                        </div>

                                        {/* Action Buttons (Clean, Streamlined, Minimal) */}
                                        <div className="flex flex-wrap items-center gap-2 text-xs font-sans w-full sm:w-auto justify-end">
                                            
                                            {/* Print Waybill Button */}
                                            <button
                                                type="button"
                                                disabled={!item.order.can_print_waybill || isSubmitting}
                                                onClick={() => {
                                                    if (!item.order.can_print_waybill || isSubmitting) return;
                                                    setSelectedOrderForWaybill(item);
                                                }}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition shadow-2xs cursor-pointer font-semibold disabled:opacity-40 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-slate-100 disabled:cursor-not-allowed"
                                                title="Print Thermal Waybill"
                                            >
                                                <Printer className="w-3.5 h-3.5" />
                                                <span className="hidden sm:inline">Print</span>
                                            </button>

                                            {/* Quick QR Code Scanner Button */}
                                            <button
                                                type="button"
                                                disabled={!item.order.can_print_waybill || isSubmitting}
                                                onClick={() => {
                                                    if (!item.order.can_print_waybill || isSubmitting) return;
                                                    setSelectedOrderForQr(item);
                                                }}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition shadow-2xs cursor-pointer font-semibold disabled:opacity-40 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-slate-100 disabled:cursor-not-allowed"
                                                title="Show QR Code for Courier Scan & Tracking"
                                            >
                                                <QrCode className={`w-3.5 h-3.5 ${item.order.can_print_waybill && !isSubmitting ? 'text-[#E00D42]' : 'text-slate-400'}`} />
                                                <span className="hidden sm:inline">QR</span>
                                            </button>

                                            {/* Cancel Button (only if pre-shipped) */}
                                            {canCancel && (
                                                <button
                                                    type="button"
                                                    disabled={!shopEligible || isSubmitting}
                                                    onClick={() => setOrderToCancel(item)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 transition shadow-2xs cursor-pointer font-semibold"
                                                    title="Decline / Cancel Order"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                    <span className="hidden sm:inline">Cancel</span>
                                                </button>
                                            )}

                                            {/* Primary Fulfillment Actions */}
                                            {needsAcceptance ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={!shopEligible || isSubmitting}
                                                        onClick={() => setOrderToAcceptAndPack(item)}
                                                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold transition cursor-pointer text-xs disabled:opacity-50"
                                                    >
                                                        Review
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={!shopEligible || isSubmitting}
                                                        onClick={() => handleAcceptAndPack(item.order_id)}
                                                        className="px-4 py-2 rounded-xl bg-[#E00D42] hover:bg-[#C20836] active:scale-[0.98] text-white font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer font-sans uppercase text-xs disabled:opacity-50"
                                                    >
                                                        <Box className="w-3.5 h-3.5" />
                                                        <span>Accept &amp; Pack</span>
                                                    </button>
                                                </>
                                            ) : needsPacking ? (
                                                <button
                                                    type="button"
                                                    disabled={!shopEligible || isSubmitting}
                                                    onClick={() => setOrderToAcceptAndPack(item)}
                                                    className="px-4 py-2 rounded-xl bg-[#E00D42] hover:bg-[#C20836] active:scale-[0.98] text-white font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer font-sans uppercase text-xs"
                                                >
                                                    <Box className="w-3.5 h-3.5" />
                                                    <span>Pack Order</span>
                                                </button>
                                            ) : needsReadyForPickup ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSchedulePickup(item.order_id)}
                                                    disabled={isSubmitting || !shopEligible}
                                                    className="px-4 py-2 rounded-xl bg-[#E00D42] hover:bg-[#C20836] disabled:opacity-50 active:scale-[0.98] text-white font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer font-sans uppercase text-xs"
                                                >
                                                    <Truck className="w-3.5 h-3.5" />
                                                    <span>Ready for Pickup</span>
                                                </button>
                                            ) : null}

                                            {item.order?.delivery?.return_ready_for_receipt && <button type="button" disabled={!shopEligible || isSubmitting} onClick={() => { setReturnOrder(item.order); setReturnErrors({}); setReturnBarcode(''); setReturnNotes(''); }} className="rounded-lg bg-[#E00D42] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Receive returned parcel</button>}
                                            {item.order?.delivery?.status === 'return_in_transit' && <span className="text-xs text-slate-700">Returning through the hubs</span>}
                                            {orderStatus === 'ready_for_pickup'  && (
                                                <span className="px-3 py-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 font-bold flex items-center gap-1.5 font-sans text-xs">
                                                    <Clock className="w-3.5 h-3.5" />
                                                    <span>Awaiting Rider Scan</span>
                                                </span>
                                            )}

                                            {['picked_up', 'at_sorting_center', 'sorted', 'assigned_to_rider', 'out_for_delivery', 'shipped', 'in_transit'].includes(orderStatus) && (
                                                <button
                                                    type="button"
                                                    onClick={() => copyToClipboard(item.order?.delivery?.tracking_number || item.order?.order_number)}
                                                    className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-sans text-xs flex items-center gap-1.5 transition cursor-pointer"
                                                    title="Click to copy tracking number"
                                                >
                                                    <span>{item.order?.delivery?.tracking_number || 'Tracking'}</span>
                                                    {copiedTracking === (item.order?.delivery?.tracking_number || item.order?.order_number) ? (
                                                        <Check className="w-3 h-3 text-emerald-600" />
                                                    ) : (
                                                        <Copy className="w-3 h-3 text-slate-400" />
                                                    )}
                                                </button>
                                            )}

                                            {['delivered', 'completed'].includes(orderStatus) && (
                                                <span className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold flex items-center gap-1 font-sans text-xs">
                                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span>{orderStatus === 'completed' ? 'Completed' : 'Delivered'}</span>
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    {/* Closed orders get a neutral note; only blocked work is shown as a warning. */}
                                    {item.order.fulfillment_feedback && <p role="status" className={`mt-3 rounded-lg px-3 py-2 text-sm ${['completed', 'cancelled', 'returned'].includes(item.order.fulfillment_feedback.code) ? 'bg-surface-100 text-ink-700' : 'bg-rose-50 text-[#9F1239]'}`}>{item.order.fulfillment_feedback.message}</p>}
                                    {(item.order.cancellation_request || orderStatus === 'cancelled') && <div className="mt-3 space-y-3">
                                        <OrderCancellationFeedback feedback={item.order.cancellation_feedback} />
                                        {item.order.cancellation_request && <OrderCancellationReview key={`${item.order.cancellation_request.id}:${item.order.cancellation_request.version}`} request={item.order.cancellation_request} disabled={isSubmitting || trackingRefreshing} />}
                                    </div>}
                                </div>
                            );
                        })}
                    </div>
                )}

                {returnOrder && <div role="dialog" aria-modal="true" aria-labelledby="return-receipt-title" className="fixed inset-0 z-50 overscroll-contain flex items-center justify-center bg-black/40 p-4">
                    <form onSubmit={receiveReturn} className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-lg border border-slate-300 bg-white p-5">
                        <h2 id="return-receipt-title" className="text-lg font-bold text-slate-900">Receive your returned parcel</h2>
                        <p className="text-sm text-slate-700">Scan the original waybill after receiving the parcel from the origin hub. This confirms receipt and marks the order returned.</p>
                        <label className="block text-sm font-semibold">Actual waybill<input required autoFocus value={returnBarcode} onChange={event => setReturnBarcode(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                        <WaybillCamera onScan={setReturnBarcode} disabled={isSubmitting} />
                        <label className="block text-sm font-semibold">Receipt notes<textarea required maxLength={1000} value={returnNotes} onChange={event => setReturnNotes(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                        {Object.entries(returnErrors).map(([key, value]) => <p key={key} role="alert" className="text-sm text-red-700">{value}</p>)}
                        <div className="flex justify-end gap-3"><button type="button" disabled={isSubmitting} onClick={() => setReturnOrder(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Close</button><button disabled={isSubmitting || !returnBarcode.trim() || !returnNotes.trim()} className="rounded-lg bg-[#E00D42] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm parcel receipt</button></div>
                    </form>
                </div>}

                {orders.last_page > 1 && <nav aria-label="Seller order pages" className="flex items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-white p-4 text-xs">
                    <PortalLink href={orders.prev_page_url ?? '#'} only={['orders', 'counts', 'filters', 'currentStatus', 'shopEligible', 'shop', 'returnReceiptToken', 'sidebarAttention', 'auth', 'flash', 'errors']} preserveState preserveScroll className={`rounded-xl border border-slate-300 px-4 py-2 font-semibold ${orders.prev_page_url && !isSubmitting ? '' : 'pointer-events-none opacity-40'}`} aria-disabled={!orders.prev_page_url || isSubmitting} onClick={event => { if (!orders.prev_page_url || isSubmitting) event.preventDefault(); }}>Previous</PortalLink>
                    <span>Page {orders.current_page} of {orders.last_page} · {orders.total} orders</span>
                    <PortalLink href={orders.next_page_url ?? '#'} only={['orders', 'counts', 'filters', 'currentStatus', 'shopEligible', 'shop', 'returnReceiptToken', 'sidebarAttention', 'auth', 'flash', 'errors']} preserveState preserveScroll className={`rounded-xl border border-slate-300 px-4 py-2 font-semibold ${orders.next_page_url && !isSubmitting ? '' : 'pointer-events-none opacity-40'}`} aria-disabled={!orders.next_page_url || isSubmitting} onClick={event => { if (!orders.next_page_url || isSubmitting) event.preventDefault(); }}>Next</PortalLink>
                </nav>}

            </div>

            {/* SELLER ACCEPT & REVIEW ORDER MODAL (THE BELOVED OLDER DESIGN) */}
            {typeof document !== 'undefined' && orderToAcceptAndPack && createPortal(
                <div className="fixed inset-0 z-[9999] overscroll-contain bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
                    <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-slate-200 font-sans my-auto space-y-5 max-h-[92vh] overflow-y-auto">
                        
                        {/* Modal Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <div className="flex items-center gap-2 text-xs font-bold text-[#E00D42] font-sans">
                                    <Box className="w-4 h-4" />
                                    <span>{orderToAcceptAndPack.order?.status === 'confirmed' ? 'Packing Step' : 'Acceptance Step'}</span>
                                </div>
                                <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                                    Review & {orderToAcceptAndPack.order?.status === 'confirmed' ? 'Pack' : 'Confirm'} Order #{orderToAcceptAndPack.order?.order_number}
                                </h3>
                                <p className="text-xs text-slate-500 font-sans">
                                    {orderToAcceptAndPack.order?.recipient_details_available
                                        ? `Verify the items and waybill before ${orderToAcceptAndPack.order?.status === 'confirmed' ? 'packing' : 'confirming and packing'}.`
                                        : 'Verify the purchased items before accepting and packing. Full delivery details and waybill unlock after acceptance.'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setOrderToAcceptAndPack(null)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Order Item Snapshot */}
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-xs font-sans">
                            <span className="text-[11px] text-slate-500 font-semibold block">Purchased items</span>
                            {orderToAcceptAndPack.order.items?.map((line: OrderItem) => <div key={line.id} className="flex items-center justify-between gap-3 py-2">
                                <div className="flex min-w-0 items-center gap-3">
                                    <img src={line.product?.featured_image || ''} alt="" className="h-14 w-14 shrink-0 rounded-xl border border-slate-300 bg-white object-cover" />
                                    <div className="min-w-0"><p className="text-xs font-bold text-slate-900">{line.product?.name}</p><p className="text-xs text-slate-500">{[line.color, line.size].filter(Boolean).join(' / ')} · Qty {line.quantity} × {formatPrice(line.unit_price)}</p></div>
                                </div><p className="text-sm font-bold">{formatPrice(line.subtotal)}</p>
                            </div>)}
                        </div>

                        {/* Customer & Order Insights */}
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 font-sans text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] text-slate-400 font-semibold block flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-[#E00D42]" />
                                    <span>Delivery Address & Customer</span>
                                </span>
                                {renderCustomerInsight(orderToAcceptAndPack.order?.buyer)}
                            </div>
                            <p className="font-bold text-slate-900">{orderToAcceptAndPack.order?.recipient_name}{orderToAcceptAndPack.order?.recipient_details_available && ` (${orderToAcceptAndPack.order?.recipient_phone || 'No phone recorded'})`}</p>
                            <p className="text-slate-600 text-xs">{[orderToAcceptAndPack.order?.recipient_details_available && orderToAcceptAndPack.order?.shipping_address, orderToAcceptAndPack.order?.shipping_city, orderToAcceptAndPack.order?.shipping_province].filter(Boolean).join(', ')}</p>
                        </div>

                        {!orderToAcceptAndPack.order?.recipient_details_available && (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 space-y-1.5 text-xs text-[#9F1239]">
                                <p className="font-semibold text-sm">Street address, phone, map pin and waybill become available after acceptance.</p>
                                <p className="leading-relaxed text-rose-900/90">
                                    <strong>Confidentiality &amp; Seller Responsibility:</strong> Under the BagooPH Terms of Use, accepting this order unlocks the buyer’s private delivery information. You must keep all buyer information strictly confidential, use it solely to fulfill this order, and assume full responsibility for protecting buyer data.
                                </p>
                            </div>
                        )}
                        {/* Thermal Waybill Preview Box */}
                        {orderToAcceptAndPack.order?.can_print_waybill && <div className="p-4 border-2 border-dashed border-slate-300 rounded-2xl space-y-3 text-xs bg-slate-50/50 font-sans">
                            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                                <div>
                                    <h4 className="text-sm font-black text-[#E00D42] tracking-tighter">Bagoo<span className="text-slate-900">EXPRESS</span></h4>
                                    <p className="text-[9px] text-slate-500 font-sans">THERMAL WAYBILL PREVIEW</p>
                                </div>
                                <span className="px-2 py-0.5 rounded bg-black text-white font-bold text-[10px] uppercase font-sans">
                                    {orderToAcceptAndPack.order?.payment_method?.toUpperCase() || 'COD'}
                                </span>
                            </div>

                            <WaybillCodes trackingNumber={orderToAcceptAndPack.order?.delivery?.tracking_number || orderToAcceptAndPack.order?.order_number || ''} compact />

                            {/* Origin & Destination */}
                            <div className="grid grid-cols-2 gap-3 border-t border-slate-300 pt-2 text-[10px]">
                                <div>
                                    <span className="font-bold text-slate-400 block uppercase text-[9px]">FROM (SENDER):</span>
                                    <p className="font-bold text-slate-900 truncate">{shop.name}</p>
                                    <p className="text-slate-500 truncate">{shop.city || 'Metro Manila'}</p>
                                </div>
                                <div className="border-l border-slate-200 pl-2">
                                    <span className="font-bold text-slate-400 block uppercase text-[9px]">TO (RECIPIENT):</span>
                                    <p className="font-bold text-slate-900 truncate">{orderToAcceptAndPack.order?.recipient_name || 'Customer'}</p>
                                    <p className="text-slate-500 truncate">{orderToAcceptAndPack.order?.shipping_city || 'Metro Manila'}</p>
                                </div>
                            </div>
                        </div>

                        }
                        {/* Action Buttons */}
                        <div className="grid grid-cols-2 gap-3 pt-2 font-sans text-xs">
                            <button
                                type="button"
                                onClick={() => setOrderToAcceptAndPack(null)}
                                className="py-3 px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold transition text-center cursor-pointer"
                            >
                                Review Later
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (orderToAcceptAndPack.order?.status === 'confirmed') {
                                        handlePackOrder(orderToAcceptAndPack.order_id);
                                    } else {
                                        handleAcceptAndPack(orderToAcceptAndPack.order_id);
                                    }
                                }}
                                disabled={isSubmitting || !shopEligible}
                                className="py-3 px-4 rounded-xl bg-[#E00D42] hover:bg-[#C20836] active:scale-[0.98] text-white font-bold transition text-center shadow-md flex items-center justify-center gap-1.5 cursor-pointer font-sans uppercase"
                            >
                                <Box className="w-4 h-4" />
                                <span>{orderToAcceptAndPack.order?.status === 'confirmed' ? 'Confirm Pack' : 'Confirm & Pack Order'}</span>
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* 1-CLICK CUSTOMER CHAT MODAL */}
            {typeof document !== 'undefined' && chatOrder && createPortal(
                <div className="fixed inset-0 z-[9999] overscroll-contain bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
                    <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-slate-200 my-auto space-y-4 font-sans max-h-[92vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2 text-[#E00D42] text-xs font-bold font-sans">
                                <MessageSquare className="w-4 h-4" />
                                <span>Customer Chat • #{chatOrder.order?.order_number}</span>
                                {chatOrder.order?.status && (
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                                        {chatOrder.order.status.replaceAll('_', ' ')}
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => { setChatOrder(null); setChatMessage(''); setChatSent(false); setChatError(''); }}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Customer info preview */}
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 text-sm">
                                    {chatOrder.order?.recipient_name || chatOrder.order?.buyer?.name || 'Customer'}
                                </span>
                                <span className="text-[11px] text-slate-500 font-sans">
                                    {chatOrder.order?.shipping_city || 'Metro Manila'}
                                </span>
                            </div>
                            {renderCustomerInsight(chatOrder.order?.buyer)}
                            {chatOrder.order?.cancellation_feedback?.reason && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                                    <span className="font-bold">Buyer cancellation note: </span>
                                    <span>{chatOrder.order.cancellation_feedback.reason}</span>
                                </div>
                            )}
                        </div>

                        {/* Conversation History Thread */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-sans block">
                                    Conversation History
                                </label>
                                {chatLoading && <span className="text-[11px] text-slate-400">Loading messages…</span>}
                            </div>
                            <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs">
                                {chatHistory.length === 0 ? (
                                    <p className="text-slate-500 text-center py-3">
                                        No messages yet for this buyer. Since the buyer interacted with your shop through order #{chatOrder.order?.order_number}, you can message them directly below.
                                    </p>
                                ) : (
                                    chatHistory.slice(-15).map((msg: any) => {
                                        const isSellerMsg = Number(msg.sender_id) === Number(shop.user_id);
                                        return (
                                            <div key={msg.id} className={`flex flex-col ${isSellerMsg ? 'items-end' : 'items-start'}`}>
                                                <div className={`max-w-[85%] rounded-2xl px-3 py-2 leading-snug ${isSellerMsg ? 'bg-[#E00D42] text-white rounded-br-xs' : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'}`}>
                                                    <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Quick Templates */}
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-sans block">
                                Quick Templates
                            </label>
                            <div className="flex flex-col gap-1.5">
                                {(chatOrder.order?.status === 'cancelled'
                                    ? [
                                        `Hello ${chatOrder.order?.recipient_name || 'Customer'}! We noticed your order #${chatOrder.order?.order_number} was cancelled. Let us know if you had any questions or need help placing a new order.`,
                                        `Hi! Thank you for checking out our shop. If there was an issue with order #${chatOrder.order?.order_number}, we are happy to assist you!`,
                                        `Hello! The item from your cancelled order #${chatOrder.order?.order_number} is still in stock whenever you would like to reorder.`,
                                    ]
                                    : [
                                        `Hello ${chatOrder.order?.recipient_name || 'Customer'}! We are currently packing your order #${chatOrder.order?.order_number} and preparing it for courier pickup.`,
                                        `Hi! Your parcel #${chatOrder.order?.order_number} is packed and scheduled for courier collection today.`,
                                        `Hello! Thank you for your order #${chatOrder.order?.order_number}. Let us know if you have any special instructions for your purchase.`,
                                    ]
                                ).map((template, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => setChatMessage(template)}
                                        className="text-left p-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs transition cursor-pointer leading-snug"
                                    >
                                        "{template}"
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Message input */}
                        <form onSubmit={handleSendQuickChat} className="space-y-3">
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-sans block">
                                    Your Message
                                </label>
                                <textarea
                                    value={chatMessage}
                                    onChange={(e) => setChatMessage(e.target.value)}
                                    rows={3}
                                    placeholder="Type a message to the customer..."
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 focus:ring-2 focus:ring-[#E00D42]/20 focus:border-[#E00D42]"
                                />
                            </div>

                            {chatError && (
                                <div role="alert" className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                                    {chatError}
                                </div>
                            )}

                            {chatSent && (
                                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2 font-medium">
                                    <Check className="w-4 h-4 text-emerald-600" />
                                    <span>Message delivered to customer inbox.</span>
                                </div>
                            )}

                            <div className="flex items-center justify-between gap-3 pt-2">
                                <Link
                                    href={route('seller.messages.index')}
                                    className="text-xs text-slate-500 hover:text-slate-800 underline font-sans"
                                >
                                    Open Full Inbox
                                </Link>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => { setChatOrder(null); setChatMessage(''); setChatSent(false); setChatError(''); }}
                                        className="py-2 px-3.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                                    >
                                        Close
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={isSubmitting || !chatMessage.trim()}
                                        className="py-2 px-4 rounded-xl bg-[#E00D42] hover:bg-[#C20836] disabled:opacity-50 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer font-sans"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>Send</span>
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* ORDER DETAILS & CHECKPOINT MODAL */}
            {typeof document !== 'undefined' && selectedOrderForDetails && createPortal(
                <div className="fixed inset-0 z-[9999] overscroll-contain bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
                    <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-slate-200 my-auto space-y-4 font-sans max-h-[92vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2 text-slate-800 text-xs font-bold font-sans">
                                <FileText className="w-4 h-4 text-[#E00D42]" />
                                <span>Order Details #{selectedOrderForDetails.order?.order_number}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedOrderForDetails(null)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Customer & Address Details */}
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block font-sans">Customer Information</span>
                                {renderCustomerInsight(selectedOrderForDetails.order?.buyer)}
                            </div>
                            <p className="font-bold text-slate-900">{selectedOrderForDetails.order?.recipient_name || selectedOrderForDetails.order?.buyer?.name}</p>
                            <p className="text-slate-600">{[selectedOrderForDetails.order?.recipient_details_available && selectedOrderForDetails.order?.shipping_address, selectedOrderForDetails.order?.shipping_city, selectedOrderForDetails.order?.shipping_province].filter(Boolean).join(', ')}</p>
                            <p className="text-slate-600 font-sans text-[11px]">{selectedOrderForDetails.order?.recipient_details_available ? selectedOrderForDetails.order?.recipient_phone || 'No phone recorded' : 'Recipient details available after acceptance'}</p>
                        </div>

                        {/* Financial Breakdown */}
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs font-sans">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block font-sans">Financial Breakdown</span>
                            <div className="flex justify-between text-slate-600">
                                <span>Gross Item Subtotal:</span>
                                <span>{formatPrice(selectedOrderForDetails.subtotal || (Number(selectedOrderForDetails.unit_price) * selectedOrderForDetails.quantity))}</span>
                            </div>
                            <div className="flex justify-between text-slate-600">
                                <span>Platform Commission (10%):</span>
                                <span className="text-rose-600">-{formatPrice(Number(selectedOrderForDetails.subtotal || (Number(selectedOrderForDetails.unit_price) * selectedOrderForDetails.quantity)) * 0.10)}</span>
                            </div>
                            <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-slate-900 text-sm">
                                <span>Estimated Seller Share (90%):</span>
                                <span className="text-emerald-600">{formatPrice(Number(selectedOrderForDetails.subtotal || (Number(selectedOrderForDetails.unit_price) * selectedOrderForDetails.quantity)) * 0.90)}</span>
                            </div>
                            <p className="border-t border-slate-200 pt-2 text-[10px] text-slate-500">
                                {selectedOrderForDetails.order?.payment_method === 'wallet'
                                    ? 'This is an estimate. Review Virtual proceeds after buyer receipt for the original wallet credits, discounts and returns.'
                                    : selectedOrderForDetails.order?.payment_status === 'paid' && selectedOrderForDetails.order?.commission_ledger?.status === 'settled'
                                    ? 'Platform COD reconciliation is recorded as settled.'
                                    : 'This is an estimate. Payout requires buyer completion and recorded COD reconciliation.'}
                            </p>
                        </div>

                        <OrderTrackingPanel compact tracking={selectedOrderForDetails.order?.tracking} onRefresh={refreshTracking} refreshing={trackingRefreshing || isSubmitting} error={actionError} />

                        <div className="pt-2 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setSelectedOrderForDetails(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* CANCEL ORDER REASON MODAL */}
            {typeof document !== 'undefined' && orderToCancel && createPortal(
                <div className="fixed inset-0 z-[9999] overscroll-contain bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
                    <form onSubmit={handleConfirmCancel} className="bg-white text-slate-900 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200 my-auto space-y-4 font-sans max-h-[92vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2 text-rose-600 text-xs font-bold font-sans">
                                <Ban className="w-4 h-4" />
                                <span>Cancel Order #{orderToCancel.order?.order_number}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setOrderToCancel(null)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="space-y-3 text-xs">
                            <div>
                                <label className="block text-slate-700 font-semibold mb-1">Reason for Cancellation</label>
                                <select
                                    value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-rose-200"
                                >
                                    {cancellationReasons.map(reason => <option key={reason} value={reason}>{reason}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className="block text-slate-700 font-semibold mb-1">Additional notes {cancelReason === 'Other reason' ? '(required)' : '(optional)'}</label>
                                <textarea
                                    required={cancelReason === 'Other reason'}
                                    maxLength={1000}
                                    value={cancelNotes}
                                    onChange={(e) => setCancelNotes(e.target.value)}
                                    rows={3}
                                    placeholder="Explain the reason for cancellation..."
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-rose-200"
                                />
                            </div>
                        </div>

                        {actionError && <p role="alert" className="text-xs text-rose-700">{actionError}</p>}
                        <div className="grid grid-cols-2 gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => setOrderToCancel(null)}
                                className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs transition text-center cursor-pointer"
                            >
                                Keep Order
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting || !shopEligible}
                                className="py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition text-center shadow-xs cursor-pointer"
                            >
                                Confirm Cancel
                            </button>
                        </div>
                    </form>
                </div>,
                document.body
            )}

            {/* PRINTABLE THERMAL WAYBILL / SHIPPING LABEL MODAL */}
            {typeof document !== 'undefined' && selectedOrderForWaybill && createPortal(
                <div className="fixed inset-0 z-[9999] overscroll-contain bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in print:p-0 print:bg-white overflow-y-auto font-sans">
                    <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-slate-300 font-sans relative my-auto print:border-none print:shadow-none print:w-full print:max-w-none">
                        
                        {/* Modal Top Bar */}
                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 print:hidden text-xs">
                            <div className="flex items-center gap-2 font-semibold text-slate-800">
                                <Printer className="w-4 h-4 text-[#E00D42]" />
                                <span>Bagoo Express Standard Thermal Waybill</span>
                            </div>
                            <button onClick={() => setSelectedOrderForWaybill(null)} className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Thermal Document Content */}
                        <div className="p-4 border-2 border-dashed border-slate-400 rounded-2xl space-y-3.5 my-3 text-xs bg-white font-sans">
                            
                            {/* Header */}
                            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2.5">
                                <div>
                                    <h2 className="text-lg font-black tracking-tighter text-[#E00D42]">Bagoo<span className="text-slate-900">EXPRESS</span></h2>
                                    <p className="text-[9px] text-slate-500 uppercase tracking-widest font-sans">STANDARD COURIER DISPATCH</p>
                                </div>
                                <div className="text-right">
                                    <span className="px-2 py-0.5 rounded bg-black text-white font-black text-xs uppercase font-sans">
                                        {selectedOrderForWaybill.order?.payment_method === 'wallet'
                                            ? selectedOrderForWaybill.order?.payment_status === 'paid' ? 'WALLET PAID · NO CASH DUE' : 'WALLET PAYMENT PENDING'
                                            : selectedOrderForWaybill.order?.payment_method?.toUpperCase() || 'COD'}
                                    </span>
                                    <p className="text-[10px] text-slate-700 font-sans font-bold mt-0.5">
                                        AMOUNT: {formatPrice(selectedOrderForWaybill.order?.total_amount || selectedOrderForWaybill.subtotal)}
                                    </p>
                                </div>
                            </div>

                            <WaybillCodes trackingNumber={selectedOrderForWaybill.order?.delivery?.tracking_number || selectedOrderForWaybill.order?.order_number || ''} />

                            {/* Origin & Destination */}
                            <div className="grid grid-cols-2 gap-3 border-b border-slate-300 pb-3 text-[11px]">
                                <div className="space-y-0.5">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase block font-sans">FROM (MERCHANT):</span>
                                    <p className="font-bold text-slate-900">{shop.name}</p>
                                    <p className="text-slate-600 text-[10px]">{shop.address || 'Address not recorded'}, {shop.city || 'City not recorded'}</p>
                                    <p className="text-slate-600 text-[10px]">{shop.phone || 'Phone not recorded'}</p>
                                </div>

                                <div className="space-y-0.5 border-l border-slate-200 pl-3">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase block font-sans">TO (RECIPIENT):</span>
                                    <OrderRecipientSummary order={selectedOrderForWaybill.order} />
                                </div>
                            </div>

                            {!selectedOrderForWaybill.order.shipping_quote && <p className="text-xs text-slate-700"><strong>Declared product weight:</strong> {declaredParcelWeight(selectedOrderForWaybill.order.items ?? []) ? `${declaredParcelWeight(selectedOrderForWaybill.order.items ?? [])} kg` : 'Not recorded'}</p>}
                            <ShippingCalculation calculation={selectedOrderForWaybill.order.shipping_quote} selfPickup={selectedOrderForWaybill.order.delivery_type === 'hub_self_pickup'} showMeasurements />
                            {/* Package Breakdown */}
                            <div className="space-y-1 text-[11px]">
                                <span className="text-[9px] font-bold text-slate-400 uppercase block font-sans">PACKAGE CONTENTS:</span>
                                {selectedOrderForWaybill.order.items?.map((line: OrderItem) => <div key={line.id} className="flex justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 p-2">
                                    <span className="font-semibold text-slate-900">{line.product?.name} {[line.color, line.size].filter(Boolean).join(' / ')}</span>
                                    <span className="shrink-0 font-semibold text-slate-900">Qty: {line.quantity}</span>
                                </div>)}
                            </div>
                        </div>

                        {/* Modal Action Controls */}
                        <div className="flex items-center justify-end gap-2.5 pt-2 print:hidden text-xs">
                            <button
                                type="button"
                                onClick={() => setSelectedOrderForWaybill(null)}
                                className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="px-5 py-2 font-bold bg-[#E00D42] hover:bg-[#C20836] active:scale-[0.98] text-white rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer font-sans"
                            >
                                <Printer className="w-4 h-4" />
                                <span>Print Thermal Label</span>
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* QUICK PARCEL QR CODE MODAL FOR COURIER / TRACKING */}
            {typeof document !== 'undefined' && selectedOrderForQr && createPortal(
                <div className="fixed inset-0 z-[9999] overscroll-contain bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto animate-fade-in font-sans">
                    <div className="bg-white text-slate-900 rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-2xl border border-slate-200 my-auto space-y-5 text-center font-sans max-h-[92vh] overflow-y-auto">
                        
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2 text-[#E00D42] text-xs font-bold font-sans">
                                <QrCode className="w-4 h-4" />
                                <span>Parcel Handover QR</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedOrderForQr(null)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="space-y-1">
                            <h3 className="font-bold text-slate-900 text-base">
                                Order #{selectedOrderForQr.order?.order_number}
                            </h3>
                            <p className="text-xs text-slate-500 font-sans">
                                Tracking: {selectedOrderForQr.order?.delivery?.tracking_number || selectedOrderForQr.order?.order_number || 'Not available yet'}
                            </p>
                        </div>

                        {actionError && <p role="alert" className="text-xs text-rose-700">{actionError}</p>}

                        {/* Operational QR identifies the same parcel as its printed tracking barcode. */}
                        <div className="p-4 bg-white border border-slate-300 rounded-lg inline-block mx-auto">
                            <QRCodeSVG value={selectedOrderForQr.order?.delivery?.tracking_number || selectedOrderForQr.order?.order_number || ''}
                                size={180} level="M" marginSize={4} />
                        </div>

                        <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                            The assigned pickup rider can scan this code to identify the parcel. Scanning alone does not confirm collection; complete the authorized pickup check before handing it over.
                        </p>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs font-sans">
                            <a
                                href={`/track/${selectedOrderForQr.order?.delivery?.tracking_number || selectedOrderForQr.order?.order_number}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                            >
                                <span>Open Tracker</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                                type="button"
                                onClick={async () => {
                                    const orderId = selectedOrderForQr.order_id;
                                    const trk = selectedOrderForQr.order?.delivery?.tracking_number || selectedOrderForQr.order?.order_number;
                                    if (await copyToClipboard(trk) && activeQrOrder.current === orderId) setSelectedOrderForQr(null);
                                }}
                                className="py-2.5 px-3 rounded-xl bg-[#E00D42] hover:bg-[#C20836] text-white font-bold transition shadow-xs flex items-center justify-center gap-1 cursor-pointer"
                            >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Code</span>
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </DashboardLayout>
    );
}
