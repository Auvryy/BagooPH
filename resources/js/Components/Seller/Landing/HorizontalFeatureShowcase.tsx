import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface SellerFeatureSlide {
    id: string;
    title: string;
    description: string;
    imageSrc: string;
    imageAlt: string;
}

interface HorizontalFeatureShowcaseProps {
    slides: SellerFeatureSlide[];
}

/**
 * Section 3: Minimalist vertical-to-horizontal scroll carousel sweeping real
 * Seller portal screenshots from right to left across a pinned white stage.
 * Sized cleanly so titles and short captions remain fully visible even on 1280x720.
 * Zero footer-peek canvas here — Section 4 renders one single unified liquid-glass
 * surface rising seamlessly out of white with zero horizontal join.
 */
export default function HorizontalFeatureShowcase({ slides }: HorizontalFeatureShowcaseProps) {
    const outerRef = useRef<HTMLDivElement>(null);
    const viewportRef = useRef<HTMLDivElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const mobileScrollerRef = useRef<HTMLDivElement>(null);

    const [activeIndex, setActiveIndex] = useState(0);
    const [progress, setProgress] = useState(0);
    const [desktopScrollPin, setDesktopScrollPin] = useState(false);

    useEffect(() => {
        const mqlDesktop = window.matchMedia('(min-width: 1024px)');
        const mqlReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        const sync = () => setDesktopScrollPin(mqlDesktop.matches && !mqlReduced.matches);
        sync();
        mqlDesktop.addEventListener('change', sync);
        mqlReduced.addEventListener('change', sync);
        return () => {
            mqlDesktop.removeEventListener('change', sync);
            mqlReduced.removeEventListener('change', sync);
        };
    }, []);

    useEffect(() => {
        if (!desktopScrollPin) {
            if (trackRef.current) trackRef.current.style.transform = '';
            return;
        }

        let raf = 0;
        let currentX = 0;
        let targetX = 0;
        let maxScroll = 0;

        const measure = () => {
            const track = trackRef.current;
            const viewport = viewportRef.current;
            if (!track || !viewport) return;
            maxScroll = Math.max(0, track.scrollWidth - viewport.clientWidth + 48);
        };

        const tick = () => {
            const outer = outerRef.current;
            if (!outer) return;
            const rect = outer.getBoundingClientRect();
            const scrollable = Math.max(1, outer.offsetHeight - window.innerHeight);
            const p = Math.min(1, Math.max(0, -rect.top / scrollable));

            targetX = p * maxScroll;
            currentX += (targetX - currentX) * 0.2;
            if (Math.abs(targetX - currentX) < 0.35) currentX = targetX;

            if (trackRef.current) {
                trackRef.current.style.transform = `translate3d(${-currentX.toFixed(1)}px, 0, 0)`;
            }

            const idx = Math.min(
                slides.length - 1,
                Math.max(0, Math.round(p * (slides.length - 1))),
            );
            setActiveIndex(idx);
            setProgress(p);

            if (Math.abs(targetX - currentX) >= 0.35) {
                raf = requestAnimationFrame(tick);
            } else {
                raf = 0;
            }
        };

        const onScroll = () => {
            if (!raf) raf = requestAnimationFrame(tick);
        };

        const onResize = () => {
            measure();
            onScroll();
        };

        measure();
        const ro = new ResizeObserver(onResize);
        if (trackRef.current) ro.observe(trackRef.current);
        if (viewportRef.current) ro.observe(viewportRef.current);

        tick();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onResize, { passive: true });

        return () => {
            if (raf) cancelAnimationFrame(raf);
            ro.disconnect();
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onResize);
        };
    }, [desktopScrollPin, slides.length]);

    // Sync mobile native horizontal scroll-snap index and progress bar.
    useEffect(() => {
        if (desktopScrollPin) return;
        const scroller = mobileScrollerRef.current;
        if (!scroller) return;

        const onScroll = () => {
            const max = Math.max(1, scroller.scrollWidth - scroller.clientWidth);
            const p = Math.min(1, Math.max(0, scroller.scrollLeft / max));
            setProgress(p);
            const idx = Math.min(
                slides.length - 1,
                Math.max(0, Math.round(p * (slides.length - 1))),
            );
            setActiveIndex(idx);
        };

        scroller.addEventListener('scroll', onScroll, { passive: true });
        return () => scroller.removeEventListener('scroll', onScroll);
    }, [desktopScrollPin, slides.length]);

    const jumpToSlide = useCallback(
        (targetIndex: number) => {
            const clamped = Math.min(slides.length - 1, Math.max(0, targetIndex));
            if (desktopScrollPin && outerRef.current) {
                const outerTop = outerRef.current.getBoundingClientRect().top + window.scrollY;
                const scrollable = Math.max(1, outerRef.current.offsetHeight - window.innerHeight);
                const frac = slides.length > 1 ? clamped / (slides.length - 1) : 0;
                window.scrollTo({
                    top: outerTop + frac * scrollable,
                    behavior: 'smooth',
                });
            } else if (mobileScrollerRef.current) {
                const child = mobileScrollerRef.current.children[clamped] as HTMLElement | undefined;
                if (child) {
                    mobileScrollerRef.current.scrollTo({
                        left: Math.max(0, child.offsetLeft - 20),
                        behavior: 'smooth',
                    });
                }
            }
            setActiveIndex(clamped);
        },
        [desktopScrollPin, slides.length],
    );

    const progressPct = Math.max(18, Math.min(100, progress * 100));

    return (
        <section
            id="features"
            data-section="features"
            className="relative scroll-mt-20 bg-[#0A0C12] border-t border-white/[0.08]"
        >
            {desktopScrollPin ? (
                <div ref={outerRef} className="relative" style={{ height: '270dvh' }}>
                    <div className="sticky top-0 flex h-[100dvh] flex-col justify-between overflow-hidden bg-[#0A0C12] pt-20 pb-7">
                        {/* Header row */}
                        <div className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-6 px-10 lg:px-14">
                            <h2 className="seller-display-heading text-[clamp(2.15rem,3.6vw,3.2rem)] text-[#F8F9FC]">
                                Inside the <em>seller portal</em>
                            </h2>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    aria-label="Previous screen"
                                    onClick={() => jumpToSlide(activeIndex - 1)}
                                    disabled={activeIndex === 0}
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/15 bg-white/[0.04] text-[#F8F9FC] transition-[background-color,opacity,transform] duration-150 hover:bg-white/[0.10] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                    type="button"
                                    aria-label="Next screen"
                                    onClick={() => jumpToSlide(activeIndex + 1)}
                                    disabled={activeIndex === slides.length - 1}
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/15 bg-white/[0.04] text-[#F8F9FC] transition-[background-color,opacity,transform] duration-150 hover:bg-white/[0.10] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                </button>
                            </div>
                        </div>

                        {/* Horizontal rail — height-capped so captions always fit inside 1280x720 */}
                        <div ref={viewportRef} className="relative my-auto w-full overflow-hidden py-2">
                            <div
                                ref={trackRef}
                                className="flex w-max items-start gap-8 pl-10 pr-14 lg:pl-14 will-change-transform"
                            >
                                {slides.map((slide) => (
                                    <article
                                        key={slide.id}
                                        className="flex w-[min(56vw,700px,calc((100dvh-250px)*1.6))] shrink-0 flex-col"
                                    >
                                        <div className="overflow-hidden rounded-[14px] border border-white/[0.12] bg-[#14161F] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.6)]">
                                            <div className="aspect-[16/10] w-full overflow-hidden bg-[#14161F]">
                                                <img
                                                    src={slide.imageSrc}
                                                    alt={slide.imageAlt}
                                                    className="h-full w-full object-cover object-top"
                                                    loading="eager"
                                                    decoding="async"
                                                />
                                            </div>
                                        </div>
                                        <div className="mt-3.5 max-w-[460px]">
                                            <h3 className="text-[18px] font-semibold tracking-[-0.015em] text-[#F8F9FC]">
                                                {slide.title}
                                            </h3>
                                            <p className="mt-1 text-[14.5px] leading-[1.5] text-[#A3AAB8]">
                                                {slide.description}
                                            </p>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        </div>

                        {/* Progress hairline */}
                        <div className="mx-auto w-full max-w-[1360px] px-10 lg:px-14">
                            <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.12]">
                                <div
                                    className="h-full rounded-full bg-[#E00D42] transition-[width] duration-100 ease-out"
                                    style={{ width: `${progressPct}%` }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                /* Mobile / reduced-motion horizontal snap carousel */
                <div className="py-14 sm:py-20">
                    <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-10">
                        <h2 className="seller-display-heading text-[clamp(2rem,7vw,2.75rem)] text-[#F8F9FC]">
                            Inside the <em>seller portal</em>
                        </h2>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                aria-label="Previous screen"
                                onClick={() => jumpToSlide(activeIndex - 1)}
                                disabled={activeIndex === 0}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/15 bg-white/[0.04] text-[#F8F9FC] active:scale-[0.97] disabled:opacity-35"
                            >
                                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                aria-label="Next screen"
                                onClick={() => jumpToSlide(activeIndex + 1)}
                                disabled={activeIndex === slides.length - 1}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/15 bg-white/[0.04] text-[#F8F9FC] active:scale-[0.97] disabled:opacity-35"
                            >
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                    </div>

                    <div
                        ref={mobileScrollerRef}
                        className="mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-3 sm:px-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                        {slides.map((slide) => (
                            <article
                                key={slide.id}
                                className="w-[88vw] max-w-[520px] shrink-0 snap-start"
                            >
                                <div className="overflow-hidden rounded-[12px] border border-white/[0.12] bg-[#14161F]">
                                    <div className="aspect-[16/10] w-full overflow-hidden bg-[#14161F]">
                                        <img
                                            src={slide.imageSrc}
                                            alt={slide.imageAlt}
                                            className="h-full w-full object-cover object-left-top"
                                            loading="eager"
                                            decoding="async"
                                        />
                                    </div>
                                </div>
                                <h3 className="mt-3 text-[16.5px] font-semibold tracking-[-0.015em] text-[#F8F9FC]">
                                    {slide.title}
                                </h3>
                                <p className="mt-1 text-[14px] leading-[1.5] text-[#A3AAB8]">
                                    {slide.description}
                                </p>
                            </article>
                        ))}
                    </div>

                    <div className="mx-auto mt-3 max-w-[1360px] px-5 sm:px-10">
                        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.12]">
                            <div
                                className="h-full rounded-full bg-[#E00D42] transition-[width] duration-150 ease-out"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
