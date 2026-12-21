import React from 'react';
import { Link } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import BagooLogo from '@/Components/BagooLogo';
import { getDomainUrl } from '@/utils/domain';

export interface LandingChapter {
    id: string;
    label: string;
}

interface SellerLandingNavProps {
    chapters: LandingChapter[];
    activeId: string;
    isSkyFooter: boolean;
    onNavigate: (id: string) => void;
    visible: boolean;
}

export default function SellerLandingNav({
    chapters,
    activeId,
    isSkyFooter,
    onNavigate,
    visible,
}: SellerLandingNavProps) {
    return (
        <>
            {/* Minimal Floating Liquid-Glass Top Bar */}
            <header
                className={`fixed top-4 inset-x-0 z-40 px-4 sm:px-6 transition-all duration-500 ${
                    visible
                        ? 'opacity-100 translate-y-0 pointer-events-auto'
                        : 'opacity-0 -translate-y-4 pointer-events-none'
                }`}
            >
                <div
                    className={`mx-auto flex h-14 max-w-[1160px] items-center justify-between px-3 sm:px-4 transition-all duration-300 ${
                        isSkyFooter ? 'liquid-glass-dock-dark text-white' : 'liquid-glass-pill text-[#0F172A]'
                    }`}
                >
                    <Link href="/" className="flex items-center gap-2.5 pl-1">
                        <BagooLogo className="h-7 w-7" rounded="rounded-[8px]" />
                        <span className="text-[14.5px] font-bold tracking-tight">
                            Bagoo
                            <span className={isSkyFooter ? 'text-white/90' : 'text-[#E00D42]'}>
                                PH
                            </span>
                        </span>
                        <span
                            className={`hidden sm:inline-block border-l pl-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] ${
                                isSkyFooter
                                    ? 'border-white/30 text-white/75'
                                    : 'border-[#0F172A]/15 text-[#475569]'
                            }`}
                        >
                            Seller
                        </span>
                    </Link>

                    <nav aria-label="Page sections" className="hidden md:flex items-center gap-1">
                        {chapters.slice(0, 4).map((ch) => {
                            const active = activeId === ch.id;
                            return (
                                <button
                                    key={ch.id}
                                    type="button"
                                    onClick={() => onNavigate(ch.id)}
                                    className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                                        active
                                            ? isSkyFooter
                                                ? 'bg-white/20 text-white'
                                                : 'bg-[#0F172A]/[0.08] text-[#0F172A]'
                                            : isSkyFooter
                                              ? 'text-white/75 hover:text-white hover:bg-white/10'
                                              : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#0F172A]/[0.04]'
                                    }`}
                                >
                                    {ch.label}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="flex items-center gap-1.5 sm:gap-2">
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className={`rounded-full px-3 sm:px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                                isSkyFooter
                                    ? 'text-white/90 hover:bg-white/15'
                                    : 'text-[#334155] hover:text-[#0F172A] hover:bg-[#0F172A]/[0.05]'
                            }`}
                        >
                            Sign in
                        </a>
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 text-[12.5px] font-semibold whitespace-nowrap ${
                                isSkyFooter
                                    ? 'rounded-full bg-white text-[#0F172A] hover:bg-white/90 shadow-sm transition'
                                    : 'seller-cta-crimson'
                            }`}
                        >
                            Open shop
                            <ArrowRight className="h-3.5 w-3.5" />
                        </a>
                    </div>
                </div>
            </header>

            {/* Whisper-Minimal Right-Edge Chapter Dot Rail (Desktop Only) */}
            <aside
                aria-label="Chapter progress"
                className={`hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-2.5 px-2 py-3 transition-all duration-500 ${
                    isSkyFooter ? 'liquid-glass-dock-dark' : 'liquid-glass-pill'
                } ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            >
                {chapters.map((ch) => {
                    const active = activeId === ch.id;
                    return (
                        <button
                            key={ch.id}
                            type="button"
                            onClick={() => onNavigate(ch.id)}
                            aria-label={`Go to ${ch.label}`}
                            title={ch.label}
                            className={`rounded-full transition-all duration-300 ${
                                active
                                    ? isSkyFooter
                                        ? 'h-5 w-2 bg-white'
                                        : 'h-5 w-2 bg-[#E00D42]'
                                    : isSkyFooter
                                      ? 'h-2 w-2 bg-white/40 hover:bg-white/75'
                                      : 'h-2 w-2 bg-[#0F172A]/20 hover:bg-[#0F172A]/45'
                            }`}
                        />
                    );
                })}
            </aside>
        </>
    );
}
