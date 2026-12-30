import PriceSegments from '@/Components/PriceSegments';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { Head, Link, router, usePage } from '@inertiajs/react';
import BuyerLayout from '@/Layouts/BuyerLayout';
import VoucherOfferList from '@/Components/VoucherOfferList';
import usePurchaseQuote, { PurchaseQuote } from '@/hooks/usePurchaseQuote';
import { Cart, CartItem, PageProps } from '@/types';
import { createCartQuantityUpdateQueue } from '@/utils/cartQuantityUpdateQueue';
import { 
    ShoppingBag, 
    Trash2, 
    Plus, 
    Minus, 
    ArrowRight, 
    ShieldCheck, 
    Truck, 
    Store,
    ArrowLeft,
    Sparkles,
    Filter,
    ArrowUpDown,
    Search,
    ShieldAlert,
    X
} from 'lucide-react';
import { buyerKycBlockMessage, buyerNeedsKycForPurchase } from '@/utils/kyc';

interface Props {
    cart: Cart;
    items: CartItem[];
    total: number;
    quote?: PurchaseQuote;
    selectedBagItemIds?: number[] | null;
    focusBagItemId?: number | null;
}

type CartQuantityQueue = ReturnType<typeof createCartQuantityUpdateQueue<CartItem>>;

export default function CartIndex({ cart, items, quote: initialQuote, selectedBagItemIds, focusBagItemId = null }: Props) {
    // Determine the most recently added or updated product in the bag
    const getMostRecentItemId = (itemList: CartItem[]): number | null => {
        if (!itemList || itemList.length === 0) return null;
        const sorted = [...itemList].sort((a, b) => {
            const timeA = new Date(a.updated_at || a.created_at || 0).getTime();
            const timeB = new Date(b.updated_at || b.created_at || 0).getTime();
            if (timeB !== timeA) return timeB - timeA;
            return b.id - a.id;
        });
        return sorted[0]?.id ?? null;
    };

    const selectableItems = items.filter(item => item.available_for_purchase === true);
    const mostRecentId = getMostRecentItemId(selectableItems);

    // Default to only checking the recent product added when opening the cart
    const [selectedIds, setSelectedIds] = useState<number[]>(() => {
        return selectedBagItemIds !== undefined && selectedBagItemIds !== null
            ? selectedBagItemIds.filter(id => selectableItems.some(item => item.id === id))
            : mostRecentId ? [mostRecentId] : [];
    });

    useEffect(() => {
        if (selectedBagItemIds !== undefined && selectedBagItemIds !== null) {
            setSelectedIds(selectedBagItemIds.filter(id => items.some(item => item.id === id && item.available_for_purchase === true)));
        }
    }, [selectedBagItemIds]);

    useEffect(() => {
        if (!focusBagItemId) return;
        const frame = window.requestAnimationFrame(() => {
            const target = document.getElementById(`bag-item-${focusBagItemId}`);
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target?.focus({ preventScroll: true });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [focusBagItemId, items]);

    type SortOption = 'recent' | 'oldest' | 'price_low' | 'price_high' | 'name_asc';
    type FilterOption = 'all' | 'selected' | 'unselected';

    const [sortBy, setSortBy] = useState<SortOption>('recent');
    const [filterBy, setFilterBy] = useState<FilterOption>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [checkoutGateMessage, setCheckoutGateMessage] = useState<string | null>(null);
    const [quantityDrafts, setQuantityDrafts] = useState<Record<number, string>>(() =>
        Object.fromEntries(items.map((item) => [item.id, String(item.quantity)]))
    );
    const quantityDraftsRef = useRef(quantityDrafts);
    const [quantityErrors, setQuantityErrors] = useState<Record<number, string>>({});
    const [quantityUpdates, setQuantityUpdates] = useState(0);
    const pendingQuantityIds = useRef(new Set<number>());
    const serverQuantities = useRef<Record<number, number>>(Object.fromEntries(items.map(item => [item.id, item.quantity])));
    const quantityQueue = useRef<CartQuantityQueue | null>(null);
    const removalPending = useRef<number | null>(null);
    const [removingId, setRemovingId] = useState<number | null>(null);
    const [removalErrors, setRemovalErrors] = useState<Record<number, string>>({});
    const { auth } = usePage<PageProps>().props;

    quantityDraftsRef.current = quantityDrafts;

    const setQuantityDraft = (itemId: number, value: string) => {
        const next = { ...quantityDraftsRef.current, [itemId]: value };
        quantityDraftsRef.current = next;
        setQuantityDrafts(next);
    };

    const markQuantityPending = (itemId: number, pending: boolean) => {
        const ids = pendingQuantityIds.current;
        if (pending && !ids.has(itemId)) {
            ids.add(itemId);
            setQuantityUpdates(ids.size);
        } else if (!pending && ids.has(itemId)) {
            ids.delete(itemId);
            setQuantityUpdates(ids.size);
        }
    };

    if (!quantityQueue.current) {
        quantityQueue.current = createCartQuantityUpdateQueue<CartItem>(change => new Promise(resolve => {
            const itemId = change.item.id;
            const currentServerQuantity = serverQuantities.current[itemId] ?? change.item.quantity;
            try {
                router.patch(route('cart.update', itemId), { quantity: change.quantity }, {
                    preserveScroll: true,
                    preserveState: true,
                    onSuccess: page => {
                        const updatedItems = (page.props as { items?: CartItem[] }).items;
                        const updatedItem = updatedItems?.find(item => item.id === itemId);
                        serverQuantities.current[itemId] = updatedItem?.quantity ?? change.quantity;
                    },
                    onError: errors => {
                        if (!quantityQueue.current?.hasQueued(itemId)) {
                            setQuantityErrors(current => ({
                                ...current,
                                [itemId]: String(errors.quantity || 'The quantity could not be updated.'),
                            }));
                        }
                    },
                    onCancel: () => {
                        if (!quantityQueue.current?.hasQueued(itemId)) {
                            setQuantityErrors(current => ({ ...current, [itemId]: 'The update was interrupted. Check the quantity and try again.' }));
                        }
                    },
                    onFinish: () => {
                        if (!quantityQueue.current?.hasQueued(itemId)) {
                            const serverQuantity = serverQuantities.current[itemId] ?? currentServerQuantity;
                            setQuantityDraft(itemId, String(serverQuantity));
                            markQuantityPending(itemId, false);
                        }
                        resolve();
                    },
                });
            } catch {
                setQuantityErrors(current => ({ ...current, [itemId]: 'The quantity could not be updated.' }));
                setQuantityDraft(itemId, String(currentServerQuantity));
                markQuantityPending(itemId, false);
                resolve();
            }
        }));
    }

    const removalFailed = useCallback((message: string) => {
        const id = removalPending.current;
        if (id !== null) setRemovalErrors(current => ({ ...current, [id]: message }));
    }, []);

    useEffect(() => {
        const isRemovalRequest = (config?: { method?: string; url?: string }) => removalPending.current !== null
            && config?.method?.toLowerCase() === 'delete'
            && new URL(config.url || '', window.location.href).pathname === new URL(route('cart.destroy', removalPending.current), window.location.href).pathname;
        const stopException = router.on('exception', event => {
            const error = event.detail.exception;
            if (!isAxiosError(error) || !isRemovalRequest(error.config)) return;
            removalFailed('Could not confirm removal. Check your connection, then try again or reload your Bag.');
            event.preventDefault();
        });
        const stopInvalid = router.on('invalid', event => {
            if (!isRemovalRequest(event.detail.response.config)) return;
            removalFailed(event.detail.response.status === 419
                ? 'Your session expired. Reload your Bag and sign in again before trying to remove this item.'
                : 'Could not confirm removal. Reload your Bag to check the item before trying again.');
            event.preventDefault();
        });
        return () => { stopException(); stopInvalid(); };
    }, [removalFailed]);

    useEffect(() => {
        setSelectedIds(current => current.filter(id => items.some(item => item.id === id && item.available_for_purchase === true)));
        const nextDrafts = { ...quantityDraftsRef.current };
        for (const item of items) {
            serverQuantities.current[item.id] = item.quantity;
            if (!pendingQuantityIds.current.has(item.id)) nextDrafts[item.id] = String(item.quantity);
        }
        quantityDraftsRef.current = nextDrafts;
        setQuantityDrafts(nextDrafts);
    }, [items]);

    useEffect(() => () => quantityQueue.current?.dispose(), []);

    // Process displayed items according to search, filter and sort options
    const displayedItems = useMemo(() => {
        let result = [...items];

        // 1. Search filter
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            result = result.filter(item => 
                item.product?.name?.toLowerCase().includes(q) ||
                item.color?.toLowerCase().includes(q) ||
                item.size?.toLowerCase().includes(q)
            );
        }

        // 2. Selection filter
        if (filterBy === 'selected') {
            result = result.filter(item => selectedIds.includes(item.id));
        } else if (filterBy === 'unselected') {
            result = result.filter(item => !selectedIds.includes(item.id));
        }

        // 3. Sorting (Default: 'recent' where the recent product is the first row)
        result.sort((a, b) => {
            if (sortBy === 'recent') {
                const timeA = new Date(a.updated_at || a.created_at || 0).getTime();
                const timeB = new Date(b.updated_at || b.created_at || 0).getTime();
                if (timeB !== timeA) return timeB - timeA;
                return b.id - a.id;
            } else if (sortBy === 'oldest') {
                const timeA = new Date(a.updated_at || a.created_at || 0).getTime();
                const timeB = new Date(b.updated_at || b.created_at || 0).getTime();
                if (timeA !== timeB) return timeA - timeB;
                return a.id - b.id;
            } else if (sortBy === 'price_low') {
                return Number(a.unit_price) - Number(b.unit_price);
            } else if (sortBy === 'price_high') {
                return Number(b.unit_price) - Number(a.unit_price);
            } else if (sortBy === 'name_asc') {
                return (a.product?.name || '').localeCompare(b.product?.name || '');
            }
            return 0;
        });

        return result;
    }, [items, searchQuery, filterBy, sortBy, selectedIds]);

    const toggleItemSelection = (id: number) => {
        if (!selectableItems.some(item => item.id === id)) return;
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === selectableItems.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(selectableItems.map(i => i.id));
        }
    };

    const maximumQuantityForItem = (item: CartItem) => {
        if (item.available_for_purchase !== true) return 0;
        const productStock = Math.max(0, Number(item.product?.stock ?? 0));
        const otherProductQuantity = items
            .filter((candidate) => candidate.id !== item.id && candidate.product_id === item.product_id)
            .reduce((sum, candidate) => sum + candidate.quantity, 0);
        let maximum = productStock - otherProductQuantity;
        const selectedColor = item.product?.variants?.colors?.find((color) => color.name === item.color);
        if (selectedColor && selectedColor.in_stock === false) {
            return 0;
        }
        const selectedSize = item.product?.variants?.sizes?.find((size) => size.name === item.size);

        if (selectedSize) {
            const otherSizeQuantity = items
                .filter((candidate) =>
                    candidate.id !== item.id
                    && candidate.product_id === item.product_id
                    && candidate.size === item.size
                )
                .reduce((sum, candidate) => sum + candidate.quantity, 0);
            maximum = Math.min(maximum, Number(selectedSize.stock) - otherSizeQuantity);
        }

        return Math.max(0, Math.min(99, maximum));
    };

    const updateQuantity = (item: CartItem, newQty: number) => {
        const maximum = maximumQuantityForItem(item);
        if (newQty < 1 || maximum < 1) return;
        if (newQty > maximum) {
            setQuantityDraft(item.id, String(maximum));
            setQuantityErrors((current) => ({
                ...current,
                [item.id]: `Only ${maximum} units are available for this selection.`,
            }));
            return;
        }

        setQuantityDraft(item.id, String(newQty));
        setQuantityErrors((current) => ({ ...current, [item.id]: '' }));
        const currentServerQuantity = serverQuantities.current[item.id] ?? item.quantity;
        const sameItemInFlight = quantityQueue.current?.isSending(item.id) ?? false;
        if (newQty === currentServerQuantity && !sameItemInFlight) {
            quantityQueue.current?.cancel(item.id);
            setQuantityDraft(item.id, String(currentServerQuantity));
            markQuantityPending(item.id, false);
            return;
        }

        markQuantityPending(item.id, true);
        quantityQueue.current?.enqueue({ item, quantity: newQty });
    };

    const changeQuantityBy = (item: CartItem, amount: number) => {
        const draft = Number(quantityDraftsRef.current[item.id] ?? item.quantity);
        updateQuantity(item, (Number.isInteger(draft) && draft >= 1 ? draft : item.quantity) + amount);
    };

    const handleQuantityInput = (item: CartItem, value: string) => {
        if (value === '') {
            setQuantityDraft(item.id, '');
            return;
        }
        if (!/^\d+$/.test(value)) return;

        const maximum = maximumQuantityForItem(item);
        const parsed = Number(value);
        if (parsed > maximum) {
            setQuantityDraft(item.id, String(Math.max(1, maximum)));
            setQuantityErrors((current) => ({
                ...current,
                [item.id]: maximum > 0
                    ? `Only ${maximum} units are available for this selection.`
                    : 'This product is currently out of stock.',
            }));
            return;
        }

        setQuantityDraft(item.id, String(Math.max(1, parsed)));
        setQuantityErrors((current) => ({ ...current, [item.id]: '' }));
    };

    const commitQuantityInput = (item: CartItem) => {
        const parsed = Number(quantityDraftsRef.current[item.id]);
        updateQuantity(item, Number.isInteger(parsed) && parsed >= 1 ? parsed : item.quantity);
    };

    const removeItem = (item: CartItem) => {
        if (removalPending.current !== null) return;
        removalPending.current = item.id;
        setRemovingId(item.id);
        setRemovalErrors(current => ({ ...current, [item.id]: '' }));
        router.delete(route('cart.destroy', item.id), {
            preserveScroll: true,
            onSuccess: () => setSelectedIds(prev => prev.filter(id => id !== item.id)),
            onError: errors => removalFailed(String(errors.item || errors.message || 'This item was not removed. Try again or reload your Bag.')),
            onCancel: () => removalFailed('Removal was interrupted. Reload your Bag to check the item, or try again.'),
            onFinish: () => { removalPending.current = null; setRemovingId(null); },
        });
    };

    const selectedItems = selectableItems.filter(item => selectedIds.includes(item.id));
    const pricing = usePurchaseQuote({
        item_ids: selectedIds,
        bag: true,
        revision: JSON.stringify(items.map(item => [item.id, item.quantity, item.product?.price, item.available_for_purchase])),
    }, initialQuote);
    const subtotal = pricing.quote.subtotal;
    const quotedItems = new Map(pricing.quote.items.map(item => [item.id, item]));
    const shipping = pricing.quote.shipping_fee;
    const grandTotal = pricing.quote.total;

    const formatPrice = (amount?: number | string | null) => {
        const numeric = Number(amount || 0);
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: 'PHP',
            minimumFractionDigits: 2,
        }).format(numeric);
    };

    const quotePrice = (amount: number) => pricing.pending || quantityUpdates > 0 ? 'Updating…' : pricing.failure ? 'Unavailable' : formatPrice(amount);

    return (
        <BuyerLayout hideChatLauncher>
            <Head title="My Shopping Bag — BagooPH" />

            <div className={`space-y-6 ${items.length > 0 ? 'pb-24 lg:pb-0' : ''}`}>
                
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#E00D42] flex items-center justify-center font-bold">
                            <ShoppingBag className="w-5 h-5" />
                        </div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Shopping Bag</h1>
                            <p className="text-xs text-slate-500 font-sans">{items.length} items ready for doorstep dispatch</p>
                        </div>
                    </div>

                    <Link
                        href={route('buyer.index')}
                        className="text-xs font-bold text-[#E00D42] hover:underline flex items-center gap-1 font-sans uppercase w-fit"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Continue Shopping</span>
                    </Link>
                </div>

                {items.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4 max-w-lg mx-auto shadow-xs">
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                            <ShoppingBag className="w-8 h-8" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-800">Your shopping bag is empty</h2>
                        <p className="text-xs text-slate-500">Discover authentic products across 14 verified departments!</p>
                        <Link
                            href={route('buyer.index')}
                            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#E00D42] text-white text-xs font-bold rounded-xl uppercase tracking-wider shadow-sm hover:bg-[#C20836] transition"
                        >
                            <span>Browse 14 Departments</span>
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        
                        {/* Cart Items List (Grouped by Shop) */}
                        <div className="lg:col-span-8 space-y-4">
                            {/* Filter & Sort Controls */}
                            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3 font-sans">
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                                    {/* Search Input in Cart */}
                                    <div className="relative flex-1">
                                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Search items in your bag..."
                                            className="w-full pl-9 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-1 focus:ring-[#E00D42] focus:border-[#E00D42] transition font-sans"
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => setSearchQuery('')}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                                            >
                                                &times;
                                            </button>
                                        )}
                                    </div>

                                    {/* Sort Dropdown */}
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-slate-500 flex items-center gap-1 shrink-0 font-medium font-sans">
                                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                                            Sort:
                                        </span>
                                        <select
                                            value={sortBy}
                                            onChange={(e) => setSortBy(e.target.value as SortOption)}
                                            className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-semibold focus:ring-1 focus:ring-[#E00D42] focus:border-[#E00D42] cursor-pointer font-sans"
                                        >
                                            <option value="recent">Recent Product First (Default)</option>
                                            <option value="oldest">Oldest Added</option>
                                            <option value="price_low">Price: Low to High</option>
                                            <option value="price_high">Price: High to Low</option>
                                            <option value="name_asc">Product Name (A-Z)</option>
                                        </select>
                                    </div>
                                </div>

                                {/* Filter Pills */}
                                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap pt-2 border-t border-slate-100 text-xs font-sans">
                                    <span className="text-slate-400 font-medium text-[11px] flex items-center gap-1 mr-1">
                                        <Filter className="w-3 h-3" />
                                        Filter:
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setFilterBy('all')}
                                        className={`px-2.5 py-1 rounded-lg font-semibold transition text-xs ${
                                            filterBy === 'all'
                                                ? 'bg-brand-50 text-brand-700'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        All ({items.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFilterBy('selected')}
                                        className={`px-2.5 py-1 rounded-lg font-semibold transition text-xs ${
                                            filterBy === 'selected'
                                                ? 'bg-[#E00D42] text-white'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        Selected ({selectedIds.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFilterBy('unselected')}
                                        className={`px-2.5 py-1 rounded-lg font-semibold transition text-xs ${
                                            filterBy === 'unselected'
                                                ? 'bg-slate-700 text-white'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        Unselected ({Math.max(0, items.length - selectedIds.length)})
                                    </button>
                                </div>
                            </div>

                            {/* Cart Items Container */}
                            <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                                <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs">
                                    <label className="flex items-center gap-2.5 cursor-pointer select-none font-bold text-slate-800">
                                        <input
                                            type="checkbox"
                                            checked={selectableItems.length > 0 && selectedIds.length === selectableItems.length}
                                            disabled={selectableItems.length === 0}
                                            onChange={toggleSelectAll}
                                            className="w-4 h-4 rounded text-[#E00D42] focus:ring-[#E00D42]/20 border-slate-300 cursor-pointer accent-[#E00D42]"
                                        />
                                        <span>Select available ({selectedIds.length}/{selectableItems.length} items)</span>
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <Store className="w-4 h-4 text-[#E00D42]" />
                                        <span className="font-semibold text-slate-600 hidden sm:inline">Bagoo Verified Merchants</span>
                                    </div>
                                </div>

                                {displayedItems.length === 0 ? (
                                    <div className="py-12 text-center space-y-2">
                                        <p className="text-xs text-slate-500 font-sans">No items match your filter criteria.</p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setFilterBy('all');
                                                setSearchQuery('');
                                                setSortBy('recent');
                                            }}
                                            className="text-xs text-[#E00D42] font-bold hover:underline font-sans"
                                        >
                                            Reset Filters
                                        </button>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-slate-100">
                                        {displayedItems.map((item) => (
                                            <div id={`bag-item-${item.id}`} key={item.id} tabIndex={-1} className="py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E00D42]">
                                                
                                                {/* Product Info with Checkbox */}
                                                <div className="flex items-center gap-3.5 min-w-0 flex-1 w-full sm:w-auto">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedIds.includes(item.id)}
                                                        disabled={item.available_for_purchase !== true}
                                                        onChange={() => toggleItemSelection(item.id)}
                                                        className="w-4 h-4 rounded text-[#E00D42] focus:ring-[#E00D42]/20 border-slate-300 cursor-pointer accent-[#E00D42] shrink-0"
                                                    />
                                                    <img
                                                        src={(item.color && item.product?.variants?.colors?.find(c => c.name === item.color)?.image_url) || item.product?.featured_image || ''}
                                                        alt={item.product?.name}
                                                        className="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0 border border-slate-200"
                                                    />
                                                    <div className="min-w-0 flex-1 space-y-1">
                                                        <div className="flex items-center gap-2">
                                                            <Link 
                                                                href={route('buyer.products.show', item.product?.slug || '')}
                                                                className="font-bold text-sm text-slate-900 hover:text-[#E00D42] transition truncate block"
                                                            >
                                                                {item.product?.name}
                                                            </Link>
                                                            {item.id === mostRecentId && (
                                                                <span className="shrink-0 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[#E00D42] text-[10px] font-bold font-sans">
                                                                    Recent
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2 text-xs font-sans">
                                                            <span className="font-black text-[#E00D42]">
                                                                {selectedIds.includes(item.id) ? quotePrice(quotedItems.get(item.id)?.unit_price ?? Number(item.unit_price)) : formatPrice(item.unit_price)}
                                                            </span>
                                                            <span className="text-slate-400">•</span>
                                                            <span className="text-slate-500 text-[11px]">
                                                                {Number(item.product?.stock ?? 0) > 0
                                                                    ? `In Stock (${item.product.stock})`
                                                                    : 'Out of stock'}
                                                            </span>
                                                        </div>
                                                        {item.available_for_purchase !== true && <p className="text-xs text-rose-700">{item.unavailable_reason ?? 'This listing is unavailable for new purchases.'}</p>}
                                                    </div>
                                                </div>

                                                {/* Quantity & Delete Controls */}
                                                <div className="flex flex-wrap items-center justify-between sm:justify-end w-full sm:w-auto gap-4 font-sans text-xs">
                                                    <div className="space-y-1">
                                                        <div className="flex items-center border border-slate-300 rounded-sm overflow-hidden">
                                                            <button
                                                                type="button"
                                                                onClick={() => changeQuantityBy(item, -1)}
                                                                disabled={Number(quantityDrafts[item.id] ?? item.quantity) <= 1 || maximumQuantityForItem(item) < 1}
                                                                className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40"
                                                                aria-label={`Decrease ${item.product?.name || 'product'} quantity`}
                                                            >
                                                                <Minus className="w-3 h-3" />
                                                            </button>
                                                            <input
                                                                type="text"
                                                                inputMode="numeric"
                                                                pattern="[0-9]*"
                                                                value={quantityDrafts[item.id] ?? String(item.quantity)}
                                                                onChange={(event) => handleQuantityInput(item, event.target.value)}
                                                                onBlur={() => commitQuantityInput(item)}
                                                                onKeyDown={(event) => {
                                                                    if (event.key === 'Enter') {
                                                                        event.currentTarget.blur();
                                                                    }
                                                                }}
                                                                disabled={maximumQuantityForItem(item) < 1}
                                                                aria-label={`${item.product?.name || 'Product'} quantity`}
                                                                className="w-14 border-x border-y-0 border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-bold text-slate-900 focus:border-[#E00D42] focus:ring-1 focus:ring-[#E00D42] disabled:bg-slate-100 disabled:text-slate-400"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => changeQuantityBy(item, 1)}
                                                                disabled={Number(quantityDrafts[item.id] ?? item.quantity) >= maximumQuantityForItem(item) || maximumQuantityForItem(item) < 1}
                                                                className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40"
                                                                aria-label={`Increase ${item.product?.name || 'product'} quantity`}
                                                            >
                                                                <Plus className="w-3 h-3" />
                                                            </button>
                                                        </div>
                                                        {quantityErrors[item.id] && (
                                                            <p className="max-w-48 text-[10px] leading-snug text-rose-700" role="alert">
                                                                {quantityErrors[item.id]}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <div className="font-bold text-slate-900 min-w-[80px] text-right">
                                                        {selectedIds.includes(item.id) ? quotePrice(quotedItems.get(item.id)?.subtotal ?? Number(item.unit_price) * item.quantity) : formatPrice(Number(item.unit_price) * item.quantity)}
                                                        {selectedIds.includes(item.id) && (quotedItems.get(item.id)?.price_segments?.length ?? 0) > 1 && <div className="mt-2 text-xs font-normal text-slate-600"><PriceSegments segments={quotedItems.get(item.id)?.price_segments} quantity={item.quantity} unitPrice={Number(item.unit_price)} /></div>}
                                                    </div>

                                                    <div className="ml-auto flex max-w-full flex-col items-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => removeItem(item)}
                                                            disabled={removingId !== null}
                                                            aria-busy={removingId === item.id}
                                                            aria-label={`Remove ${item.product?.name || 'product'} from your Bag`}
                                                            className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition disabled:cursor-wait disabled:opacity-50"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                        {removalErrors[item.id] && <div role="alert" className="max-w-56 space-y-2 text-xs text-rose-700">
                                                            <p>{removalErrors[item.id]}</p>
                                                            <div className="flex flex-wrap gap-3">
                                                                <button type="button" disabled={removingId !== null} onClick={() => removeItem(item)} className="font-semibold underline disabled:opacity-50">Try again</button>
                                                                <button type="button" disabled={removingId !== null} onClick={() => router.reload()} className="font-semibold underline disabled:opacity-50">Reload Bag</button>
                                                            </div>
                                                        </div>}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            {pricing.current && pricing.offers.some(offer => offer.issuer === 'shop') && <section aria-label="Selected shop offers" className="space-y-4 rounded-2xl border border-slate-300 bg-white p-5">
                                <h2 className="font-bold text-slate-900">Offers from selected shops</h2>
                                {pricing.quote.shops.map(shop => <div key={shop.shop_id} className="space-y-3 border-t border-slate-300 pt-4"><h3 className="text-sm font-semibold text-slate-800">{shop.shop_name}</h3>
                                    <VoucherOfferList offers={pricing.offers.filter(offer => offer.shop_id === shop.shop_id)} allowSave /></div>)}
                            </section>}
                        </div>

                        {/* Order Summary */}
                        <div className="lg:col-span-4 space-y-4">
                            {/* Summary Totals Card */}
                            <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4 font-sans text-xs">
                                <h3 className="font-black text-slate-900 text-sm uppercase tracking-wider pb-3 border-b border-slate-100">
                                    Order Summary
                                </h3>

                                <div className="space-y-2 text-slate-600">
                                    <div className="flex justify-between">
                                        <span>Merchandise Subtotal ({selectedItems.length} selected):</span>
                                        <span className="font-bold text-slate-900">{quotePrice(subtotal)}</span>
                                    </div>

                                    <div className="flex justify-between">
                                        <span>Courier Shipping Fee:</span>
                                        <span className={shipping === 0 ? 'text-emerald-600 font-bold' : 'font-bold text-slate-900'}>
                                            {quotePrice(shipping)}
                                        </span>
                                    </div>
                                </div>

                                <div className="pt-3 border-t border-slate-100 flex justify-between items-baseline text-sm">
                                    <span className="font-bold text-slate-900">Total Payment:</span>
                                    <span className="text-xl font-black text-[#E00D42] font-sans">
                                        {quotePrice(grandTotal)}
                                    </span>
                                </div>

                                {selectedIds.length > 0 && <p role="status" aria-live="polite" className="text-xs text-slate-600">
                                    {pricing.pending || quantityUpdates > 0 ? 'Updating selected items and per-shop shipping…' : pricing.failure || 'Shipping is calculated separately for each shop.'}
                                </p>}
                                {selectedIds.length === 0 ? (
                                    <button
                                        type="button"
                                        disabled
                                        className="w-full py-3 bg-slate-100 border border-slate-200 text-slate-400 font-bold rounded-xl uppercase tracking-wider text-xs cursor-not-allowed text-center select-none"
                                    >
                                        Select Items to Checkout
                                    </button>
                                ) : buyerNeedsKycForPurchase(auth.user) ? (
                                    <>
                                        {checkoutGateMessage && (
                                            <div role="alert" className="mb-2 p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-[11px] flex items-start gap-2">
                                                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                                                <div className="flex-1 space-y-1">
                                                    <p className="font-semibold">Checkout is locked until verification.</p>
                                                    <p className="leading-relaxed">{checkoutGateMessage}</p>
                                                    {auth.user?.role === 'buyer' && (
                                                        <Link
                                                            href={route('buyer.profile', { tab: 'account' })}
                                                            className="inline-flex text-[#E00D42] font-bold hover:underline"
                                                        >
                                                            Open identity verification
                                                        </Link>
                                                    )}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setCheckoutGateMessage(null)}
                                                    className="text-amber-700 hover:text-amber-950"
                                                    aria-label="Dismiss verification message"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setCheckoutGateMessage(buyerKycBlockMessage(auth.user))}
                                            className="w-full py-3 bg-slate-400 hover:bg-slate-500 text-white font-bold rounded-xl uppercase tracking-wider transition shadow-sm flex items-center justify-center gap-2 text-xs"
                                        >
                                            <ShieldAlert className="w-4 h-4" />
                                            <span>Verify ID to Continue ({selectedIds.length})</span>
                                        </button>
                                    </>
                                ) : !pricing.ready || quantityUpdates > 0 ? (
                                    <button type="button" disabled className="w-full rounded-xl bg-slate-100 py-3 text-xs font-bold text-slate-500">
                                        {pricing.pending || quantityUpdates > 0 ? 'Updating total…' : 'Total unavailable'}
                                    </button>
                                ) : (
                                    <Link
                                        href={route('checkout.index', { items: selectedIds.join(',') })}
                                        className="w-full py-3 bg-[#E00D42] hover:bg-[#C20836] active:scale-[0.98] text-white font-bold rounded-xl uppercase tracking-wider transition shadow-md flex items-center justify-center gap-2 text-xs"
                                    >
                                        <span>Proceed to Checkout ({selectedIds.length})</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </Link>
                                )}

                                <div className="flex items-center justify-center gap-2 text-[10px] text-slate-400 pt-2">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                                    <span>100% Secure Checkout Guaranteed</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

            </div>

            {items.length > 0 && (
                <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] lg:hidden">
                    <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[11px] font-medium text-slate-500">{selectedIds.length} selected</p>
                            <p className="text-base font-black tabular-nums text-[#E00D42] truncate">{quotePrice(grandTotal)}</p>
                        </div>
                        {selectedIds.length === 0 ? (
                            <button
                                type="button"
                                disabled
                                className="shrink-0 min-h-11 px-4 rounded-xl bg-slate-100 border border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-xs cursor-not-allowed"
                            >
                                Select Items
                            </button>
                        ) : buyerNeedsKycForPurchase(auth.user) ? (
                            <button
                                type="button"
                                onClick={() => setCheckoutGateMessage(buyerKycBlockMessage(auth.user))}
                                className="shrink-0 min-h-11 px-4 rounded-xl bg-slate-500 text-white font-bold uppercase tracking-wider text-xs flex items-center gap-1.5"
                            >
                                <ShieldAlert className="w-4 h-4" />
                                <span>Verify ID ({selectedIds.length})</span>
                            </button>
                        ) : !pricing.ready || quantityUpdates > 0 ? (
                            <button type="button" disabled className="shrink-0 min-h-11 px-4 rounded-xl bg-slate-100 text-xs font-bold text-slate-500">
                                {pricing.pending || quantityUpdates > 0 ? 'Updating…' : 'Unavailable'}
                            </button>
                        ) : (
                            <Link
                                href={route('checkout.index', { items: selectedIds.join(',') })}
                                className="shrink-0 min-h-11 px-4 rounded-xl bg-[#E00D42] hover:bg-[#C20836] active:scale-[0.98] text-white font-bold uppercase tracking-wider text-xs shadow-sm flex items-center gap-1.5"
                            >
                                <span>Checkout ({selectedIds.length})</span>
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        )}
                    </div>
                </div>
            )}
        </BuyerLayout>
    );
}
