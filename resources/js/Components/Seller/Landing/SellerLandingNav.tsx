import React from 'react';
import { Link } from '@inertiajs/react';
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
    scrollProgress: number;
    onNavigate: (id: string) => void;
    visible: boolean;
}

export default function SellerLandingNav({
    chapters,
    activeId,
    isSkyFooter,
    scrollProgress,
    onNavigate,
    visible,
}: SellerLandingNavProps) {
    return (
        <>
            <header
                className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
                    visible
                        ? 'opacity-100 translate-y-0 pointer-events-auto'
                        : 'opacity-0 -translate-y-2 pointer-events-none'
                }`}
                style={{
                    background: isSkyFooter
                        ? 'linear-gradient(180deg, rgba(24, 66, 110, 0.45) 0%, rgba(24, 66, 110, 0) 100%)'
                        : 'linear-gradient(180deg, rgba(246, 244, 239, 0.94) 0%, rgba(246, 244, 239, 0.78) 64%, rgba(246, 244, 239, 0) 100%)',
                }}
            >
                <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-6 sm:px-10 lg:px-14">
                    <Link href="/" className="flex items-center gap-2.5">
                        <BagooLogo className="h-[26px] w-[26px]" rounded="rounded-[6px]" />
                        <span
                            className={`text-[15px] font-semibold tracking-[-0.02em] transition-colors ${
                                isSkyFooter ? 'text-white' : 'text-[#14171F]'
                            }`}
                        >
                            Bagoo
                            <span className={isSkyFooter ? 'text-white/85' : 'text-[#E00D42]'}>
                                PH
                            </span>
                        </span>
                    </Link>

                    <nav aria-label="Seller story sections" className="hidden md:flex items-center gap-8">
                        {chapters.slice(0, 4).map((ch) => {
                            const active = activeId === ch.id;
                            return (
                                <button
                                    key={ch.id}
                                    type="button"
                                    onClick={() => onNavigate(ch.id)}
                                    className={`relative py-1 text-[14px] font-medium transition-colors ${
                                        active
                                            ? isSkyFooter
                                                ? 'text-white'
                                                : 'text-[#14171F]'
                                            : isSkyFooter
                                              ? 'text-white/75 hover:text-white'
                                              : 'text-[#525B6B] hover:text-[#14171F]'
                                    }`}
                                >
                                    {ch.label}
                                    <span
                                        className={`absolute inset-x-0 -bottom-0.5 h-[1.5px] transition-all duration-300 ${
                                            active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                                        } ${isSkyFooter ? 'bg-white' : 'bg-[#E00D42]'}`}
                                    />
                                </button>
                            );
                        })}
                    </nav>

                    <div className="flex items-center gap-5">
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className={`text-[14px] font-medium transition-colors ${
                                isSkyFooter
                                    ? 'text-white/90 hover:text-white'
                                    : 'text-[#14171F] hover:text-[#B80935]'
                            }`}
                        >
                            Sign in
                        </a>
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className={`inline-flex items-center rounded-full px-4.5 py-2 text-[13.5px] font-semibold whitespace-nowrap transition-colors ${
                                isSkyFooter
                                    ? 'bg-white text-[#14171F] hover:bg-[#F6F4EF]'
                                    : 'seller-cta-primary'
                            }`}
                        >
                            Open shop
                        </a>
                    </div>
                </div>
            </header>

            <div
                aria-hidden="true"
                className={`hidden xl:block fixed right-7 top-1/2 -translate-y-1/2 z-30 h-24 w-[2px] rounded-full transition-opacity duration-500 ${
                    isSkyFooter ? 'bg-white/25' : 'bg-[#14171F]/12'
                } ${visible ? 'opacity-100' : 'opacity-0'}`}
            >
                <div
                    className={`w-full rounded-full origin-top transition-colors duration-300 ${
                        isSkyFooter ? 'bg-white' : 'bg-[#E00D42]'
                    }`}
                    style={{
                        height: `${Math.max(14, Math.min(100, scrollProgress * 100))}%`,
                    }}
                />
            </div>
        </>
    );
}
