import ProductSaleOffer from '@/Components/ProductSaleOffer';
import ProductSpecifications, { ProductFactsSummary } from '@/Components/ProductSpecifications';
import { defaultVariantRegularPrice, firstAvailableVariantSelection, selectedRegularPrice, saleUnitPrice } from '@/utils/productPricing';
import React, { useEffect, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import BuyerLayout from '@/Layouts/BuyerLayout';
import VoucherOfferList from '@/Components/VoucherOfferList';
import SavedProductButton from '@/Components/SavedProductButton';
import ProductCard from '@/Components/ProductCard';
import BagHeartButton from '@/Components/BagHeartButton';
import useBodyScrollLock from '@/hooks/useBodyScrollLock';
import { productQuantityError } from '@/utils/productQuantity';
import RatingStars, { ratingLabel } from '@/Components/RatingStars';
import { PageProps, Product, Review } from '@/types';
import { 
    Star, 
    Truck, 
    ShieldCheck, 
    ShoppingBag, 
    Heart, 
    Share2, 
    Store, 
    MessageSquare, 
    Check, 
    Plus, 
    Minus, 
    Tag, 
    Clock, 
    ChevronRight,
    ArrowLeft,
    Sparkles,
    CheckCircle2,
    Camera,
    Image as ImageIcon,
    X,
    ThumbsUp,
    Copy
} from 'lucide-react';

import { useAmbientColor } from '@/Hooks/useAmbientColor';
import ChatModal from '@/Components/ChatModal';
import { buyerKycBlockMessage, buyerNeedsKycForPurchase } from '@/utils/kyc';

interface VariationColor {
    id: string;
    name: string;
    hex: string;
    image_url?: string | null;
    in_stock: boolean;
}

interface VariationSize {
    id: string;
    name: string;
    extra_price: number;
    stock: number;
}

interface Variations {
    pricing_mode?: 'surcharge' | 'independent';
    combinations?: import('@/Components/VariantStockMatrix').StockCombination[];
    option1_name?: string | null;
    option2_name?: string | null;
    colors: VariationColor[];
    sizes: VariationSize[];
}

interface ShopStats {
    rating: number | string | null;
    products_count: number;
    review_count: number;
    response_rate: string | null;
    joined: string | null;
}

interface Props {
    shopOffers?: import('@/hooks/usePurchaseQuote').VoucherOffer[];
    product: Product & {
        reviews?: Review[];
    };
    variations: Variations;
    relatedProducts: Product[];
    shopStats: ShopStats;
    purchaseAllowance?: number | null;
    cartQuantities?: Array<{
        color?: string | null;
        size?: string | null;
        quantity: number;
    }>;
}

export default function BuyerProductDetail({
    product,
    variations,
    relatedProducts,
    shopStats,
    cartQuantities = [],
    purchaseAllowance = null,
    shopOffers = [],
}: Props) {
    const colorsList = variations?.colors || [];
    const sizesList = variations?.sizes || [];
    const initialVariantSelection = firstAvailableVariantSelection({ ...product, variants: variations });
    const [selectedColor, setSelectedColor] = useState<VariationColor | null>(() => colorsList.find(color => color.name === initialVariantSelection?.color) ?? null);
    const [selectedSize, setSelectedSize] = useState<VariationSize | null>(() => sizesList.find(size => size.name === initialVariantSelection?.size) ?? null);
    const [hasChosenVariant, setHasChosenVariant] = useState(false);
    const [quantityInput, setQuantityInput] = useState('1');
    const [selectedImage, setSelectedImage] = useState(product.featured_image || '');
    const [isAdding, setIsAdding] = useState(false);
    const addBusy = useRef(false);
    const [addedSuccess, setAddedSuccess] = useState(false);
    const [lightboxImage, setLightboxImage] = useState<string | null>(null);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [copiedShareLink, setCopiedShareLink] = useState(false);
    const [shareLinkStatus, setShareLinkStatus] = useState('');
    const [shareLinkError, setShareLinkError] = useState('');
    const [isShareModalOpen, setIsShareModalOpen] = useState(false);
    useBodyScrollLock(Boolean(lightboxImage) || isShareModalOpen);
    const [purchaseGateMessage, setPurchaseGateMessage] = useState<string | null>(null);
    const [cartFeedback, setCartFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const { auth } = usePage<PageProps>().props;

    const getShareUrl = () => {
        if (typeof window !== 'undefined') {
            return `${window.location.origin}/product/${product.slug}`;
        }
        return `/product/${product.slug}`;
    };

    const handleCopyShareLink = async () => {
        const shareUrl = getShareUrl();
        setShareLinkStatus('');
        setShareLinkError('');
        try {
            let copied = false;
            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                try {
                    await navigator.clipboard.writeText(shareUrl);
                    copied = true;
                } catch {
                    // Fall back to document copy when clipboard permission is unavailable.
                }
            }
            if (!copied && typeof document !== 'undefined') {
                const input = document.createElement('textarea');
                input.value = shareUrl;
                input.setAttribute('readonly', '');
                input.style.position = 'fixed';
                input.style.opacity = '0';
                document.body.appendChild(input);
                try {
                    input.select();
                    copied = document.execCommand('copy');
                } finally {
                    input.remove();
                }
            }
            if (!copied) throw new Error('Clipboard copy is unavailable.');
            setCopiedShareLink(true);
            setShareLinkStatus('Product link copied. Paste it into Messenger to share the product preview.');
            setTimeout(() => setCopiedShareLink(false), 2500);
        } catch {
            setCopiedShareLink(false);
            setShareLinkError('Could not copy the product link. Select the link above and copy it manually.');
        }
    };

    const handleNativeShare = async () => {
        const shareUrl = getShareUrl();
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({
                    title: `${product.name} | BagooPH`,
                    text: `Check out ${product.name} on BagooPH`,
                    url: shareUrl,
                });
                setIsShareModalOpen(false);
            } catch (err: any) {
                if (err?.name === 'AbortError') return;
            }
        }
    };

    const handleMessengerShare = async () => {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({ title: `${product.name} | BagooPH`, text: `Check out ${product.name} on BagooPH`, url: getShareUrl() });
                setIsShareModalOpen(false);
                return;
            } catch (err: any) {
                if (err?.name === 'AbortError') return;
            }
        }
        await handleCopyShareLink();
    };

    const openSocialShare = (platform: 'facebook' | 'twitter' | 'whatsapp' | 'telegram') => {
        const url = encodeURIComponent(getShareUrl());
        const text = encodeURIComponent(`Check out ${product.name} on BagooPH!`);

        let targetUrl = '';
        switch (platform) {
            case 'facebook':
                targetUrl = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
                break;
            case 'twitter':
                targetUrl = `https://twitter.com/intent/tweet?url=${url}&text=${text}`;
                break;
            case 'whatsapp':
                targetUrl = `https://api.whatsapp.com/send?text=${text}%20${url}`;
                break;
            case 'telegram':
                targetUrl = `https://t.me/share/url?url=${url}&text=${text}`;
                break;
        }

        if (targetUrl && typeof window !== 'undefined') {
            window.open(targetUrl, '_blank', 'noopener,noreferrer,width=600,height=450');
        }
    };

    // Dynamic Ambient Color Extraction
    const { ambientGlow, subtleBackground, accentColor } = useAmbientColor(
        selectedImage || product.featured_image,
        selectedColor?.hex,
        0.20
    );

    // Dynamic price calculation based on selected size/variation
    const completeSelection = (!colorsList.length || selectedColor !== null) && (!sizesList.length || selectedSize !== null);
    const selectedCombination = variations.combinations?.find(row => row.color === (selectedColor?.name ?? null) && row.size === (selectedSize?.name ?? null));
    const hasDefaultCombinations = Boolean(variations.combinations?.length);
    const hasVariantOptions = colorsList.length > 0 || sizesList.length > 0;
    const hasResolvedVariantPrice = hasDefaultCombinations || hasChosenVariant || !hasVariantOptions;
    const defaultRegularPrice = defaultVariantRegularPrice({ ...product, variants: variations });
    const regularPrice = hasResolvedVariantPrice && completeSelection ? selectedRegularPrice({ ...product, variants: variations }, selectedColor?.name ?? null, selectedSize?.name ?? null)
        : hasDefaultCombinations ? defaultRegularPrice : Number(product.price_range?.regular_min ?? product.price);
    const currentPrice = !hasResolvedVariantPrice && product.price_range
        ? Number(product.price_range.min)
        : saleUnitPrice(product, regularPrice);
    
    const currentComparePrice = product.sale_offer?.active && currentPrice < regularPrice ? regularPrice
        : product.compare_at_price && Number(product.compare_at_price) > Number(product.price) ? regularPrice + Number(product.compare_at_price) - Number(product.price) : 0;
    const discountPct = currentComparePrice > currentPrice ? Math.round(((currentComparePrice - currentPrice) / currentComparePrice) * 100) : 0;

    const showPriceRange = !hasResolvedVariantPrice && product.price_range && Number(product.price_range.max) > Number(product.price_range.min);
    const selectionStock = hasDefaultCombinations ? Number(selectedCombination?.stock ?? (completeSelection ? 0 : product.stock)) : Math.min(product.stock, selectedSize ? selectedSize.stock : product.stock);
    const sizeAvailable = (size: VariationSize) => hasDefaultCombinations
        ? (variations.combinations ?? []).some(row => row.size === size.name && (!selectedColor || row.color === selectedColor.name) && Number(row.stock) > 0)
        : Number(product.stock) > 0 && Number(size.stock ?? product.stock) > 0;
    const isProductOutOfStock = Number(product.stock) <= 0;
    const isSelectionOutOfStock = selectedColor?.in_stock === false || selectionStock <= 0;
    const totalProductInCart = cartQuantities.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const selectedSizeInCart = hasDefaultCombinations
        ? cartQuantities.filter(item => (item.color ?? null) === (selectedColor?.name ?? null) && (item.size ?? null) === (selectedSize?.name ?? null)).reduce((sum, item) => sum + Number(item.quantity || 0), 0)
        : selectedSize
        ? cartQuantities
            .filter((item) => item.size === selectedSize.name)
            .reduce((sum, item) => sum + Number(item.quantity || 0), 0)
        : totalProductInCart;
    const selectedLineInCart = cartQuantities.find((item) =>
        (item.color ?? null) === (selectedColor?.name ?? null)
        && (item.size ?? null) === (selectedSize?.name ?? null)
    )?.quantity ?? 0;
    const maxAddableQuantity = product.shop?.vacation_mode || selectedColor?.in_stock === false
        ? 0
        : Math.max(0, Math.min(
            99 - selectedLineInCart,
            product.stock - totalProductInCart,
            (purchaseAllowance ?? Number.MAX_SAFE_INTEGER) - totalProductInCart,
            selectionStock - selectedSizeInCart
        ));
    const quantity = Math.max(1, Number(quantityInput) || 1);

    // Collect all review customer photos for photo gallery
    const allCustomerPhotos = (product.reviews || []).flatMap(r => r.images || []).filter(Boolean);

    const handleQuantityChange = (delta: number) => {
        const next = Math.max(1, Math.min(quantity + delta, maxAddableQuantity));
        setQuantityInput(String(next));
        setCartFeedback(null);
    };

    const handleQuantityInput = (value: string) => {
        setQuantityInput(value);
        const error = productQuantityError(value, maxAddableQuantity);
        setCartFeedback(error ? { type: 'error', message: error } : null);
    };

    const handleAddToBag = (buyNow: boolean = false) => {
        if (addBusy.current) return;
        if (buyNow && buyerNeedsKycForPurchase(auth.user)) {
            setPurchaseGateMessage(buyerKycBlockMessage(auth.user));
            return;
        }

        if ((colorsList.length > 0 && !selectedColor) || (sizesList.length > 0 && !selectedSize)) {
            setCartFeedback({ type: 'error', message: 'Choose each product option before continuing.' });
            return;
        }
        const quantityError = productQuantityError(quantityInput, maxAddableQuantity);
        if (quantityError) {
            setCartFeedback({ type: 'error', message: quantityError });
            return;
        }

        if (maxAddableQuantity < 1) {
            setCartFeedback({
                type: 'error',
                message: isSelectionOutOfStock
                    ? 'This product selection is currently out of stock.'
                    : 'All currently available units are already in your Shopping Bag.',
            });
            return;
        }

        addBusy.current = true;
        setIsAdding(true);
        setAddedSuccess(false);
        setCartFeedback(null);

        router.post(route('cart.store'), {
            product_id: product.id,
            quantity: quantity,
            color: selectedColor?.name,
            size: selectedSize?.name,
            buy_now: buyNow,
        }, {
            preserveScroll: true,
            onSuccess: () => {
                setIsAdding(false);
                setAddedSuccess(true);
                setCartFeedback({ type: 'success', message: `${quantity} added to your Shopping Bag.` });
                setTimeout(() => setAddedSuccess(false), 2500);

            },
            onError: (errors) => {
                setIsAdding(false);
                setAddedSuccess(false);
                setCartFeedback({
                    type: 'error',
                    message: String(errors.quantity || errors.product_id || 'The item could not be added. Please review the quantity and try again.'),
                });
            },
            onFinish: () => { addBusy.current = false; setIsAdding(false); },
        });
    };

    const formatPrice = (val: string | number | undefined | null) => {
        const num = Number(val || 0);
        return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(num);
    };



    // Gallery images combining primary + multi-angle shots + variant edition photos
    const rawImages = [
        product.featured_image,
        ...(product.images?.map(img => img.image_url) || [
            'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1581605405669-fcdf81165afa?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?auto=format&fit=crop&w=800&q=80',
        ]),
        ...(colorsList.map(c => c.image_url).filter(Boolean) as string[]),
    ];
    const galleryImages = Array.from(new Set(rawImages.filter(Boolean))) as string[];

    return (
        <BuyerLayout hideChatLauncher>
            <Head>
                <title>{`${product.name} — BagooPH`}</title>
                <meta name="description" content={product.description ? product.description.slice(0, 160) : `Buy ${product.name} on BagooPH. Authentic product from ${product.shop?.name || 'verified seller'} with nationwide Cash on Delivery.`} />
                <meta property="og:title" content={`${product.name} — BagooPH`} />
                <meta property="og:description" content={product.description ? product.description.slice(0, 160) : `Buy ${product.name} on BagooPH with Cash on Delivery.`} />
                <meta property="og:image" content={galleryImages[0] || '/bagoo.svg'} />
                <meta property="og:type" content="product" />
                <meta name="twitter:card" content="summary_large_image" />
                <meta name="twitter:title" content={`${product.name} — BagooPH`} />
                <meta name="twitter:description" content={product.description ? product.description.slice(0, 160) : `Buy ${product.name} on BagooPH.`} />
                <meta name="twitter:image" content={galleryImages[0] || '/bagoo.svg'} />
            </Head>

            {/* Lightbox Modal for Customer Photo Zoom */}
            {lightboxImage && (
                <div 
                    className="fixed inset-0 z-50 overscroll-contain bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in"
                    onClick={() => setLightboxImage(null)}
                >
                    <div className="relative max-w-3xl max-h-[85vh] overflow-hidden rounded-2xl bg-black">
                        <button
                            onClick={() => setLightboxImage(null)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/20 hover:bg-white/40 text-white flex items-center justify-center z-10 transition"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img 
                            src={lightboxImage} 
                            alt="Customer review photo preview" 
                            className="w-full h-full object-contain max-h-[80vh]" 
                        />
                    </div>
                </div>
            )}

            <div className="relative space-y-6 w-full font-sans pb-24 lg:pb-0">
                
                {/* Dynamic Ethereal Ambient Glow Aura */}
                <div 
                    className="absolute -top-12 -left-12 -right-12 h-[520px] pointer-events-none rounded-3xl blur-3xl opacity-90 transition-all duration-700 ease-out z-0"
                    style={{ background: ambientGlow }}
                />

                {/* Breadcrumbs Navigation */}
                <nav className="relative z-10 flex items-center gap-1.5 sm:gap-2 text-xs font-sans text-slate-500 min-w-0 overflow-hidden">
                    <Link href={route('buyer.index')} className="hover:text-[#E00D42] transition flex items-center gap-1 shrink-0">
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Marketplace Home</span>
                        <span className="sm:hidden">Marketplace</span>
                    </Link>
                    <span className="shrink-0">/</span>
                    <span className="text-slate-700 hidden sm:inline truncate">{product.category?.name || 'Catalog'}</span>
                    <span className="hidden sm:inline shrink-0">/</span>
                    <span className="text-slate-900 font-bold truncate min-w-0">{product.name}</span>
                </nav>

                {/* 1. MASTER PRODUCT STAGE (GALLERY + VARIATION ENGINE) */}
                <div className="relative z-10 bg-white/95 backdrop-blur-md rounded-3xl p-4 sm:p-8 shadow-md border border-slate-200/80 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
                    
                    {/* Left Column: Multi-Angle Interactive Gallery */}
                    <div className="lg:col-span-5 space-y-3 sm:space-y-4">
                        {/* Primary Viewport Image */}
                        <div className="aspect-[4/3] sm:aspect-square rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden relative group">
                            <img
                                src={selectedImage || galleryImages[0]}
                                alt={product.name}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            {!showPriceRange && discountPct > 0 && (
                                <span className="absolute top-3 right-3 px-2 py-1 rounded bg-[#E00D42] text-white font-sans text-xs font-black shadow-xs">
                                    -{discountPct}% OFF
                                </span>
                            )}
                            <span className="absolute top-3 left-3 px-2 py-1 rounded bg-black/80 backdrop-blur-xs text-white font-sans text-[10px] font-bold uppercase tracking-wider">
                                PRODUCT PHOTOS
                            </span>
                        </div>

                        {/* Thumbnail Selector Strip */}
                        <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                            {galleryImages.map((imgUrl, index) => (
                                <button
                                    key={index}
                                    type="button"
                                    onClick={() => setSelectedImage(imgUrl)}
                                    className={`w-16 h-16 rounded-xl overflow-hidden border-2 transition shrink-0 ${
                                        selectedImage === imgUrl ? 'border-[#E00D42] shadow-xs' : 'border-slate-200 hover:border-slate-400'
                                    }`}
                                >
                                    <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>

                        {/* Saved products & protection */}
                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 text-xs font-sans text-slate-500 border-t border-slate-200">
                            <SavedProductButton productId={product.id} />
                            <div className="flex items-center gap-1 text-[#E00D42] font-bold min-w-0">
                                <ShieldCheck className="w-4 h-4 shrink-0" />
                                <span className="truncate">BagooPH Buyer Protection</span>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Title, Live Variation Selectors, Pricing & CTA */}
                    <div className="lg:col-span-7 space-y-6">
                        
                        {/* Title & Ratings Overview */}
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#E00D42] text-white font-sans text-[10px] font-black uppercase tracking-wider">
                                    APPROVED SHOP
                                </span>
                                <span className="text-xs text-slate-400 font-sans">SKU: {selectedCombination?.sku || product.sku || 'Not provided'}</span>
                            </div>

                            <div className="flex items-start justify-between gap-3">
                                <h1 className="min-w-0 flex-1 text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                                    {product.name}
                                </h1>
                                <button
                                    type="button"
                                    onClick={() => setIsShareModalOpen(true)}
                                    title="Share product link"
                                    className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-[#E00D42] hover:border-slate-300 hover:bg-slate-50 transition shrink-0 cursor-pointer flex items-center gap-1.5"
                                >
                                    <Share2 className="w-4 h-4" />
                                    <span className="text-xs font-sans font-semibold hidden sm:inline">
                                        Share
                                    </span>
                                </button>
                            </div>
                            <ProductFactsSummary product={product} />

                            <div className="flex items-center gap-4 text-xs font-sans pt-1">
                                <div className="flex items-center gap-1 text-[#E00D42] font-bold">
                                    <span className="underline">{ratingLabel(product.rating)}</span>
                                    <RatingStars value={product.rating} className="w-3.5 h-3.5" color="fill-[#E00D42] text-[#E00D42]" />
                                </div>
                                <span className="text-slate-300">|</span>
                                <span className="text-slate-600 font-bold">{product.verified_review_count ?? 0} Verified ratings</span>
                                <span className="text-slate-300">|</span>
                                <span className="text-slate-600 font-bold">{product.sales_count ?? 0} Sold</span>
                            </div>
                        </div>

                        {/* High-Contrast Pricing Strip */}
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-baseline gap-3">
                            <span className="text-2xl sm:text-3xl font-black text-[#E00D42] font-sans">
                                {showPriceRange && product.price_range
                                    ? `${formatPrice(product.price_range.min)} – ${formatPrice(product.price_range.max)}`
                                    : formatPrice(currentPrice)}
                            </span>
                            {!showPriceRange && discountPct > 0 && (
                                <span className="text-sm font-sans text-slate-400 line-through">
                                    {formatPrice(currentComparePrice)}
                                </span>
                            )}
                        </div>

                        {/* Delivery and payment information */}
                        <div className="space-y-2 font-sans text-xs text-slate-600 border-y border-slate-100 py-3">
                            <div className="flex items-center gap-3">
                                <Truck className="w-4 h-4 text-emerald-600" />
                                <span><strong>Delivery updates:</strong> Follow recorded parcel checkpoints after ordering</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <ShieldCheck className="w-4 h-4 text-[#E00D42]" />
                                <span><strong>Payment:</strong> Cash on Delivery (COD)</span>
                            </div>
                        </div>

                        {/* VARIATION SELECTOR 1 */}
                        <ProductSaleOffer product={product} />
                        {product.shop?.vacation_mode && <p role="status" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">On vacation. This shop has paused new purchases. Your Bag and existing orders stay available.</p>}
                        {product.purchase_limit && <p className="mb-4 text-sm text-slate-600">Limit {product.purchase_limit} per buyer across orders. You can buy {purchaseAllowance ?? product.purchase_limit} more.</p>}
                        {colorsList.length > 0 && (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-xs font-sans">
                                    <span className="text-slate-500 font-bold uppercase">
                                        {variations?.option1_name || 'Color / Edition'}:
                                    </span>
                                    <span className="text-slate-900 font-black">{selectedColor?.name || 'Choose an option'}</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {colorsList.map((color) => (
                                        <button
                                            key={color.id}
                                            type="button"
                                            onClick={() => {
                                                setHasChosenVariant(true);
                                                setSelectedColor(color);
                                                if (variations.combinations?.length) {
                                                    const matchingRows = variations.combinations.filter(row => row.color === color.name);
                                                    const combination = matchingRows.find(row => Number(row.stock) > 0 && row.size === (selectedSize?.name ?? null))
                                                        ?? matchingRows.find(row => Number(row.stock) > 0)
                                                        ?? matchingRows[0];
                                                    setSelectedSize(sizesList.find(size => size.name === combination?.size) ?? null);
                                                }
                                                if (color.image_url) {
                                                    setSelectedImage(color.image_url);
                                                }
                                            }}
                                            className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold transition ${
                                                selectedColor?.id === color.id
                                                    ? 'border-[#E00D42] bg-[#E00D42]/5 text-[#E00D42] shadow-2xs ring-1 ring-[#E00D42]'
                                                    : 'border-slate-200 text-slate-700 hover:border-slate-400 bg-white'
                                            }`}
                                        >
                                            {color.image_url ? (
                                                <img
                                                    src={color.image_url}
                                                    alt={color.name}
                                                    className="w-5 h-5 rounded-md object-cover border border-slate-200 shrink-0"
                                                />
                                            ) : (
                                                <span
                                                    className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                                                    style={{ backgroundColor: color.hex }}
                                                />
                                            )}
                                            <span>{color.name}</span>
                                            {selectedColor?.id === color.id && <Check className="w-3 h-3 shrink-0 text-[#E00D42]" />}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* VARIATION SELECTOR 2 */}
                        {sizesList.length > 0 && (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-xs font-sans">
                                    <span className="text-slate-500 font-bold uppercase">
                                        {variations?.option2_name || 'Specification / Size'}:
                                    </span>
                                    <span className="text-slate-900 font-black">{selectedSize?.name || 'Choose an option'}</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {sizesList.map((size) => (
                                        <button
                                            key={size.id}
                                            type="button"
                                            onClick={() => { setHasChosenVariant(true); setSelectedSize(size); }}
                                            disabled={!sizeAvailable(size)}
                                            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                                selectedSize?.id === size.id
                                                    ? 'border-[#E00D42] bg-[#E00D42]/5 text-[#E00D42] shadow-2xs'
                                                    : 'border-slate-200 text-slate-700 hover:border-slate-400'
                                            }`}
                                        >
                                            <span>{size.name}</span>
                                            {!hasDefaultCombinations && size.extra_price > 0 && (
                                                <span className="text-[10px] text-slate-400 ml-1">
                                                    (+{formatPrice(size.extra_price)})
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Quantity Selector */}
                        <div className="flex flex-wrap items-center gap-3 sm:gap-6 pt-2">
                            <span className="text-xs text-slate-500 font-bold uppercase font-sans w-auto sm:w-24">Quantity:</span>
                            <div className="flex flex-wrap items-center gap-3 font-sans text-xs">
                                <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden bg-white">
                                    <button
                                        type="button"
                                        onClick={() => handleQuantityChange(-1)}
                                        disabled={quantity <= 1 || maxAddableQuantity < 1}
                                        className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer"
                                        aria-label="Decrease quantity"
                                    >
                                        <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        value={quantityInput}
                                        onChange={(event) => handleQuantityInput(event.target.value)}
                                        aria-invalid={productQuantityError(quantityInput, maxAddableQuantity) !== null}
                                        maxLength={2}
                                        disabled={maxAddableQuantity < 1}
                                        aria-label="Product quantity"
                                        className="w-14 border-x border-y-0 border-slate-300 bg-white px-2 py-2 text-center text-xs font-bold text-slate-900 focus:border-[#E00D42] focus:ring-1 focus:ring-[#E00D42] disabled:bg-slate-100 disabled:text-slate-400"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleQuantityChange(1)}
                                        disabled={quantity >= maxAddableQuantity || maxAddableQuantity < 1}
                                        className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer"
                                        aria-label="Increase quantity"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <span className="text-slate-500 text-[11px]">
                                    {selectedColor?.in_stock === false
                                        ? 'The selected option is currently unavailable'
                                        : selectionStock <= 0
                                        ? 'This product selection is out of stock'
                                        : maxAddableQuantity > 0
                                        ? `${maxAddableQuantity} more available to add${totalProductInCart > 0 ? ` · ${totalProductInCart} already in your bag` : ''}`
                                        : 'Maximum available quantity is already in your bag'}
                                </span>
                            </div>
                        </div>

                        {cartFeedback && (
                            <div
                                role="status"
                                className={`mt-3 rounded-sm border px-3.5 py-3 text-xs font-semibold ${
                                    cartFeedback.type === 'success'
                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                        : 'border-rose-300 bg-rose-50 text-rose-800'
                                }`}
                            >
                                {cartFeedback.message}
                            </div>
                        )}

                        {/* Action Buttons: Add to Bag & Buy Now */}
                        {purchaseGateMessage && (
                            <div role="alert" className="mt-4 p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-3">
                                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                                <div className="space-y-1.5 flex-1">
                                    <p className="font-semibold">Purchasing is locked until your identity is verified.</p>
                                    <p className="leading-relaxed">{purchaseGateMessage}</p>
                                    {auth.user?.role === 'buyer' && (
                                        <Link
                                            href={route('buyer.profile', { tab: 'account' })}
                                            className="inline-flex items-center text-[#E00D42] font-bold hover:underline"
                                        >
                                            Open identity verification
                                        </Link>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPurchaseGateMessage(null)}
                                    className="text-amber-700 hover:text-amber-950"
                                    aria-label="Dismiss verification message"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                        <div className="pt-4 flex flex-col sm:flex-row gap-3">
                            <button
                                type="button"
                                onClick={() => handleAddToBag(false)}
                                disabled={isAdding || maxAddableQuantity <= 0 || isSelectionOutOfStock}
                                className={`flex-1 py-3.5 px-6 rounded-xl font-bold uppercase text-xs tracking-wider transition flex items-center justify-center gap-2 border-2 ${
                                    addedSuccess
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'bg-[#E00D42]/10 border-[#E00D42] text-[#E00D42] hover:bg-[#E00D42] hover:text-white'
                                }`}
                            >
                                {addedSuccess ? (
                                    <>
                                        <Check className="w-4 h-4" />
                                        <span>Added to Bag!</span>
                                    </>
                                ) : (
                                    <>
                                        <ShoppingBag className="w-4 h-4" />
                                        <span>{isSelectionOutOfStock ? 'Out of stock' : 'Add to Bag'}</span>
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => handleAddToBag(true)}
                                disabled={isAdding || maxAddableQuantity <= 0 || isSelectionOutOfStock}
                                className="flex-1 py-3.5 px-6 rounded-xl bg-[#E00D42] hover:bg-[#C20836] active:scale-[0.98] text-white font-bold uppercase text-xs tracking-wider transition shadow-md flex items-center justify-center gap-2"
                            >
                                <span>{isSelectionOutOfStock ? 'Unavailable' : 'Buy Now'}</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* 2. VERIFIED STORE CARD */}
                {product.shop && (
                    <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                        <div className="flex items-center gap-4 min-w-0 w-full md:w-auto">
                            <div className="w-14 h-14 rounded-2xl bg-slate-100 overflow-hidden border border-slate-200 shrink-0">
                                <img src={product.shop.logo || 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=300&q=80'} alt="" className="w-full h-full object-cover" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                    <h3 className="font-bold text-slate-900 text-base truncate">{product.shop.name}</h3>
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold font-sans">
                                        APPROVED SHOP
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 font-sans mt-0.5">{product.shop.city || 'Location unavailable'}</p>
                                <div className="flex items-center gap-2 mt-2 font-sans text-xs">
                                    <Link
                                        href={route('shop.show', product.shop.slug)}
                                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg transition"
                                    >
                                        View Shop
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => setIsChatOpen(true)}
                                        className="px-3 py-1.5 bg-[#E00D42] hover:bg-[#C20836] text-white font-bold rounded-lg transition flex items-center gap-1"
                                    >
                                        <MessageSquare className="w-3.5 h-3.5" />
                                        <span>Chat Now</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Store Metrics */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 font-sans text-xs text-slate-600 border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-8">
                            <div>
                                <span className="text-slate-400 block text-[10px] uppercase">Ratings</span>
                                <span className="font-bold text-[#E00D42] text-sm">{ratingLabel(shopStats.rating)}</span>
                            </div>
                            <div>
                                <span className="text-slate-400 block text-[10px] uppercase">Products</span>
                                <span className="font-bold text-slate-800 text-sm">{shopStats.products_count} Items</span>
                            </div>
                            <div>
                                <span className="text-slate-400 block text-[10px] uppercase">Review reply rate</span>
                                <span className="font-bold text-emerald-600 text-sm">{shopStats.response_rate ?? 'No verified reviews'}</span>
                            </div>
                            <div><span className="text-slate-400 block text-[10px] uppercase">Shop opened</span><span className="font-bold text-sm">{shopStats.joined ? new Date(shopStats.joined).toLocaleDateString('en-PH') : 'Date unavailable'}</span></div>
                        </div>
                    </div>
                )}

                {/* 3. PRODUCT DESCRIPTION & SPECIFICATIONS */}
                <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-slate-100 space-y-6 font-sans">
                    <ProductSpecifications product={product} />

                    {shopOffers.length > 0 && <section aria-label="Shop offers" className="space-y-3"><h3 className="font-bold text-slate-900">Shop offers</h3><VoucherOfferList offers={shopOffers} allowSave /></section>}
                    <div>
                        <h3 className="font-black text-slate-900 text-lg mb-2 uppercase tracking-wider font-sans">
                            Product Description
                        </h3>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {product.description}
                        </p>
                    </div>
                </div>

                {/* 4. VERIFIED RATINGS & CUSTOMER PHOTO GALLERY */}
                <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-slate-100 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                        <div>
                            <h3 className="font-black text-slate-900 text-lg uppercase tracking-wider font-sans">
                                Customer Reviews & Photos
                            </h3>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-2xl font-black text-[#E00D42]">{ratingLabel(product.rating)}</span>
                                <RatingStars value={product.rating} />
                                <span className="text-xs text-slate-500 font-sans">({product.verified_review_count ?? 0} Verified Reviews)</span>
                            </div>
                        </div>
                    </div>

                    {/* Customer Photo Gallery Thumbnails */}
                    {allCustomerPhotos.length > 0 && (
                        <div className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                            <div className="flex items-center gap-2 font-sans text-xs font-bold text-slate-800 uppercase">
                                <Camera className="w-4 h-4 text-[#E00D42]" />
                                <span>Customer Submitted Photos ({allCustomerPhotos.length})</span>
                            </div>
                            <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                                {allCustomerPhotos.map((photoUrl, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => setLightboxImage(photoUrl)}
                                        className="w-20 h-20 rounded-xl overflow-hidden border-2 border-transparent hover:border-[#E00D42] shadow-xs shrink-0 group relative transition"
                                    >
                                        <img src={photoUrl} alt="Review photo" className="w-full h-full object-cover group-hover:scale-105 transition" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Individual Review Cards */}
                    <div className="space-y-4">
                        {product.reviews && product.reviews.length > 0 ? (
                            product.reviews.map((rev) => (
                                <div key={rev.id} className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
                                    <div className="flex items-center justify-between text-xs font-sans">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                                                {(rev.buyer?.name || 'V').charAt(0).toUpperCase()}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-bold text-slate-900">{rev.buyer?.name || 'Shopper'}</span>
                                                <span className={`text-[10px] font-bold ${rev.verified_purchase ? 'text-emerald-700' : 'text-slate-500'}`}>{rev.verified_purchase ? 'Verified Purchase' : 'Unverified legacy review'}</span>
                                                {(rev.score_excluded || rev.moderation_status === 'excluded_courier_issue') && (
                                                    <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                                                        Excluded from product score (Delivery issue)
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="text-slate-400">{rev.created_at ? new Date(rev.created_at).toLocaleDateString() : 'Recent'}</span>
                                    </div>

                                    {/* Star Rating */}
                                    <RatingStars value={rev.rating} className="w-3.5 h-3.5" />
                                    {rev.purchased_options && [rev.purchased_options.color, rev.purchased_options.size].some(Boolean) && <p className="text-xs text-slate-600">Purchased option: {[rev.purchased_options.color, rev.purchased_options.size].filter(Boolean).join(' · ')}</p>}

                                    {/* Review Comment */}
                                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{rev.comment}</p>
                                    {rev.reply && <div className="rounded-xl border border-slate-300 bg-white p-3 text-xs space-y-1">
                                        <p className="font-bold text-[#E00D42]">Seller reply · {rev.reply.shop_name || product.shop?.name}</p>
                                        <p className="whitespace-pre-line text-slate-700">{rev.reply.text}</p>
                                        <p className="text-slate-500">Published {new Date(rev.reply.created_at).toLocaleDateString('en-PH')}{rev.reply.updated_at !== rev.reply.created_at ? ` · Updated ${new Date(rev.reply.updated_at).toLocaleDateString('en-PH')}` : ''}</p>
                                    </div>}

                                    {/* Attached Review Photos */}
                                    {rev.images && rev.images.length > 0 && (
                                        <div className="flex items-center gap-2 pt-1">
                                            {rev.images.map((imgUrl, imgIdx) => (
                                                <button
                                                    key={imgIdx}
                                                    type="button"
                                                    onClick={() => setLightboxImage(imgUrl)}
                                                    className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 hover:border-[#E00D42] transition"
                                                >
                                                    <img src={imgUrl} alt="Review attachment" className="w-full h-full object-cover" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))
                        ) : (
                            <div className="p-8 rounded-2xl bg-slate-50 text-slate-500 text-xs font-sans text-center space-y-2">
                                <Sparkles className="w-6 h-6 text-[#E00D42] mx-auto" />
                                <p className="font-bold text-slate-800">No customer reviews yet</p>
                                <p>Be the first verified customer to rate this item and upload photo proofs!</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* You May Also Like */}
                {relatedProducts && relatedProducts.length > 0 && (
                    <section aria-labelledby="you-may-also-like-heading" className="mt-6 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-[#E00D42]" />
                                <h2 id="you-may-also-like-heading" className="text-sm font-black uppercase tracking-wider text-slate-900 font-sans">
                                    You may also like
                                </h2>
                            </div>
                            <Link
                                href={route('buyer.search', product.category?.slug ? { category: product.category.slug } : {})}
                                className="text-xs font-bold text-[#E00D42] hover:underline font-sans flex items-center gap-0.5"
                            >
                                See more <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
                            {relatedProducts.map((related) => (
                                <ProductCard
                                    key={related.id}
                                    product={related}
                                    heartControl={<BagHeartButton product={related} />}
                                    href={route('buyer.products.show', related.slug)}
                                />
                            ))}
                        </div>
                    </section>
                )}

            </div>

            {/* Live Chat Modal */}
            <ChatModal
                isOpen={isChatOpen}
                onClose={() => setIsChatOpen(false)}
                receiverId={product.shop?.user_id || 2}
                receiverName={product.shop?.name || 'Merchant Support'}
                shopName={product.shop?.name}
                product={product}
            />

            {/* Dedicated Unified Share Modal */}
            {isShareModalOpen && (
                <div 
                    className="fixed inset-0 z-50 overscroll-contain bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans"
                    onClick={() => setIsShareModalOpen(false)}
                >
                    <div 
                        className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-y-auto max-h-[92vh] border border-slate-200 space-y-4 p-5 animate-scale-up"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-red-50 text-[#E00D42] flex items-center justify-center">
                                    <Share2 className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="font-bold text-sm text-slate-900 leading-tight">Share this Product</h3>
                                    <p className="text-[11px] text-slate-500 font-sans">Share the product page and its preview image</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsShareModalOpen(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        {shareLinkStatus && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">{shareLinkStatus}</p>}
                        {shareLinkError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">{shareLinkError}</p>}

                        {/* Product Summary Snapshot */}
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 flex items-center gap-3">
                            <img
                                src={product.featured_image || ''}
                                alt={product.name}
                                className="w-14 h-14 rounded-lg object-cover bg-white border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                                <span className="px-1.5 py-0.5 rounded bg-[#E00D42] text-white text-[9px] font-sans font-bold uppercase tracking-wider">
                                    Bagoo product
                                </span>
                                <h4 className="font-bold text-xs text-slate-900 truncate mt-1">{product.name}</h4>
                                <p className="font-sans font-black text-sm text-[#E00D42]">{formatPrice(currentPrice)}</p>
                            </div>
                        </div>

                        {/* Copy Link Input Strip */}
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-sans font-bold uppercase tracking-wider text-slate-500">
                                Product Page Link
                            </label>
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    readOnly
                                    value={getShareUrl()}
                                    className="flex-1 px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs font-sans text-slate-700 truncate select-all focus:outline-none focus:ring-1 focus:ring-[#E00D42]"
                                />
                                <button
                                    type="button"
                                    onClick={handleCopyShareLink}
                                    className={`px-3.5 py-2 rounded-xl text-xs font-sans font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs ${
                                        copiedShareLink
                                            ? 'bg-emerald-600 text-white'
                                            : 'border border-line-300 bg-white hover:bg-surface-100 text-ink-900'
                                    }`}
                                >
                                    {copiedShareLink ? (
                                        <>
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Copied!</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-3.5 h-3.5" />
                                            <span>Copy Link</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Social Share Grid */}
                        <div className="space-y-2 pt-2 border-t border-slate-100">
                            <label className="text-[11px] font-sans font-bold uppercase tracking-wider text-slate-500">
                                Share to Socials
                            </label>
                            <div className="grid grid-cols-5 gap-2">
                                {/* The native share sheet exposes Messenger where the browser/device provides it; otherwise the link is copied for pasting into a chat. */}
                                <button
                                    type="button"
                                    onClick={handleMessengerShare}
                                    className="flex flex-col items-center justify-center rounded-xl border border-slate-200/80 p-2.5 transition hover:border-blue-500 hover:bg-blue-50/50 group"
                                >
                                    <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#0866FF] text-white transition-transform group-hover:scale-105">
                                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                                    </div>
                                    <span className="text-[10px] font-sans font-bold text-slate-700 group-hover:text-blue-600">Messenger</span>
                                </button>
                                {/* Facebook */}
                                <button
                                    type="button"
                                    onClick={() => openSocialShare('facebook')}
                                    className="flex flex-col items-center justify-center p-2.5 rounded-xl border border-slate-200/80 hover:border-blue-500 hover:bg-blue-50/50 transition group cursor-pointer"
                                >
                                    <div className="w-8 h-8 rounded-full bg-[#1877F2] text-white flex items-center justify-center mb-1 group-hover:scale-105 transition-transform font-bold text-sm">
                                        f
                                    </div>
                                    <span className="text-[10px] font-sans font-bold text-slate-700 group-hover:text-blue-600">Facebook</span>
                                </button>

                                {/* X (Twitter) */}
                                <button
                                    type="button"
                                    onClick={() => openSocialShare('twitter')}
                                    className="flex flex-col items-center justify-center p-2.5 rounded-xl border border-slate-200/80 hover:border-slate-800 hover:bg-slate-50 transition group cursor-pointer"
                                >
                                    <div className="w-8 h-8 rounded-full bg-black text-white flex items-center justify-center mb-1 group-hover:scale-105 transition-transform font-bold text-xs">
                                        X
                                    </div>
                                    <span className="text-[10px] font-sans font-bold text-slate-700 group-hover:text-slate-900">X / Twitter</span>
                                </button>

                                {/* WhatsApp */}
                                <button
                                    type="button"
                                    onClick={() => openSocialShare('whatsapp')}
                                    className="flex flex-col items-center justify-center p-2.5 rounded-xl border border-slate-200/80 hover:border-emerald-500 hover:bg-emerald-50/50 transition group cursor-pointer"
                                >
                                    <div className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center mb-1 group-hover:scale-105 transition-transform font-bold text-[11px]">
                                        WA
                                    </div>
                                    <span className="text-[10px] font-sans font-bold text-slate-700 group-hover:text-emerald-600">WhatsApp</span>
                                </button>

                                {/* Telegram */}
                                <button
                                    type="button"
                                    onClick={() => openSocialShare('telegram')}
                                    className="flex flex-col items-center justify-center p-2.5 rounded-xl border border-slate-200/80 hover:border-sky-500 hover:bg-sky-50/50 transition group cursor-pointer"
                                >
                                    <div className="w-8 h-8 rounded-full bg-[#229ED9] text-white flex items-center justify-center mb-1 group-hover:scale-105 transition-transform font-bold text-[11px]">
                                        TG
                                    </div>
                                    <span className="text-[10px] font-sans font-bold text-slate-700 group-hover:text-sky-600">Telegram</span>
                                </button>
                            </div>

                            {/* Native Device Share (Optional trigger) */}
                            {typeof navigator !== 'undefined' && !!(navigator as any).share && (
                                <button
                                    type="button"
                                    onClick={handleNativeShare}
                                    className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-sans text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer mt-1"
                                >
                                    <Share2 className="w-3.5 h-3.5 text-[#E00D42]" />
                                    <span>More Options (Native Device Share)</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Floating Toast for Copied Link */}
            {copiedShareLink && (
                <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 bg-slate-900 text-white text-xs font-sans px-4 py-2.5 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2 animate-fade-in pointer-events-none">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Product link copied to clipboard</span>
                </div>
            )}

            {/* Mobile Sticky Purchase Bar */}
            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-md px-3 py-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] lg:hidden">
                <div className="mx-auto flex max-w-[1200px] items-center gap-2.5">
                    <div className="min-w-0 shrink-0 max-w-[36%]">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 leading-none">Price</p>
                        <p className="mt-0.5 truncate text-sm font-black tabular-nums text-[#E00D42]">
                            {showPriceRange && product.price_range
                                ? `${formatPrice(product.price_range.min)}+`
                                : formatPrice(currentPrice)}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => handleAddToBag(false)}
                        disabled={isAdding || maxAddableQuantity <= 0 || isSelectionOutOfStock}
                        className={`flex-1 min-h-11 rounded-xl border-2 px-3 text-[11px] font-bold uppercase tracking-wide transition flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                            addedSuccess
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-[#E00D42]/10 border-[#E00D42] text-[#E00D42]'
                        }`}
                    >
                        {addedSuccess ? <Check className="w-3.5 h-3.5 shrink-0" /> : <ShoppingBag className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{addedSuccess ? 'Added' : isSelectionOutOfStock ? 'Sold out' : 'Add to Bag'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => handleAddToBag(true)}
                        disabled={isAdding || maxAddableQuantity <= 0 || isSelectionOutOfStock}
                        className="flex-1 min-h-11 rounded-xl bg-[#E00D42] hover:bg-[#C20836] px-3 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm transition disabled:opacity-50"
                    >
                        Buy Now
                    </button>
                </div>
            </div>
        </BuyerLayout>
    );
}
