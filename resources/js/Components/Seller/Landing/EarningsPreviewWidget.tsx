import React, { useState } from 'react';

function formatPeso(value: number): string {
    return '₱' + Math.round(value).toLocaleString('en-PH');
}

export default function EarningsPreviewWidget() {
    const [orderPrice, setOrderPrice] = useState(1200);
    const min = 250;
    const max = 10000;
    const pct = ((orderPrice - min) / (max - min)) * 100;

    const sellerShare = orderPrice * 0.9;
    const platformCommission = orderPrice * 0.1;

    return (
        <div className="rounded-[22px] bg-white/70 p-5 sm:p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_12px_28px_-16px_rgba(15,23,42,0.16)] border border-white/85 backdrop-blur-xl">
            <div className="flex items-baseline justify-between gap-4">
                <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#475569]">
                        Product Sale Price
                    </p>
                    <p className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-[-0.03em] tabular-nums text-[#0F172A]">
                        {formatPeso(orderPrice)}
                    </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#FDF2F4] px-3 py-1 text-[11px] font-bold tracking-[0.06em] uppercase text-[#C20836]">
                    90 / 10 Split
                </span>
            </div>

            <div className="mt-4">
                <input
                    type="range"
                    aria-label="Product sale price in Philippine pesos"
                    min={min}
                    max={max}
                    step={50}
                    value={orderPrice}
                    onChange={(e) => setOrderPrice(Number(e.target.value))}
                    className="seller-range-slider"
                    style={{
                        background: `linear-gradient(90deg, #E00D42 0%, #E00D42 ${pct}%, rgba(15,23,42,0.12) ${pct}%, rgba(15,23,42,0.12) 100%)`,
                    }}
                />
                <div className="mt-1.5 flex justify-between text-[11px] font-medium text-[#64748B] tabular-nums">
                    <span>₱250</span>
                    <span>₱10,000</span>
                </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-[16px] bg-white/85 p-3.5 border border-white/90">
                    <p className="text-[11px] font-medium text-[#475569]">
                        Seller share (90%)
                    </p>
                    <p className="mt-1 text-xl font-bold tracking-[-0.025em] tabular-nums text-[#0F172A]">
                        {formatPeso(sellerShare)}
                    </p>
                </div>
                <div className="rounded-[16px] bg-[#0F172A]/[0.035] p-3.5 border border-white/75">
                    <p className="text-[11px] font-medium text-[#475569]">
                        Platform fee (10%)
                    </p>
                    <p className="mt-1 text-xl font-bold tracking-[-0.025em] tabular-nums text-[#334155]">
                        {formatPeso(platformCommission)}
                    </p>
                </div>
            </div>

            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#0F172A]/[0.08] flex">
                <div className="h-full w-[90%] bg-[#E00D42] rounded-l-full" />
                <div className="h-full w-[10%] bg-[#334155]/45 rounded-r-full" />
            </div>

            <p className="mt-3 text-[11.5px] leading-relaxed text-[#475569]">
                Shipping and handling are accounted separately. Applies to Cash on Delivery and Bagoo Wallet orders.
            </p>
        </div>
    );
}
