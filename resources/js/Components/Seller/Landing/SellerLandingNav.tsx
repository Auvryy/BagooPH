import React, { useEffect, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Menu, X } from 'lucide-react';
import BagooLogo from '@/Components/BagooLogo';
import { getDomainUrl } from '@/utils/domain';

export type NavTheme = 'transparent' | 'solid';

interface NavSectionItem {
    id: string;
    label: string;
}

interface SellerLandingNavProps {
    sections: NavSectionItem[];
    activeId: string;
    theme: NavTheme;
    visible: boolean;
    onNavigate: (id: string) => void;
}

export default function SellerLandingNav({
    sections,
    activeId,
    theme,
    visible,
    onNavigate,
}: SellerLandingNavProps) {
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        if (!mobileOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setMobileOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [mobileOpen]);

    const isSolid = theme === 'solid';

    const headerClasses = isSolid
        ? 'bg-[#0A0C12]/85 backdrop-blur-md border-b border-white/[0.08]'
        : 'bg-transparent border-b border-transparent';

    const handleSelect = (id: string) => {
        setMobileOpen(false);
        onNavigate(id);
    };

    return (
        <>
            <header
                className={`fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,opacity,transform] duration-150 ease-out ${headerClasses} ${
                    visible
                        ? 'translate-y-0 opacity-100 pointer-events-auto'
                        : '-translate-y-2 opacity-0 pointer-events-none'
                }`}
            >
                <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between px-5 sm:h-[72px] sm:px-10 lg:px-14">
                    <Link
                        href="/"
                        className="flex items-center gap-2.5 whitespace-nowrap rounded-lg"
                    >
                        <BagooLogo className="h-[26px] w-[26px] shrink-0" rounded="rounded-[6px]" />
                        <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[#F8F9FC] transition-colors duration-150">
                            Bagoo
                            <span className="text-[#E00D42] transition-colors duration-150">
                                PH
                            </span>
                        </span>
                    </Link>

                    <nav aria-label="Page sections" className="hidden md:flex items-center gap-8">
                        {sections.map((section) => {
                            const isActive = activeId === section.id;
                            return (
                                <button
                                    key={section.id}
                                    type="button"
                                    onClick={() => handleSelect(section.id)}
                                    className={`relative whitespace-nowrap py-2 text-[14.5px] font-medium transition-colors duration-150 ${
                                        isActive
                                            ? 'text-white'
                                            : 'text-white/75 hover:text-white'
                                    }`}
                                >
                                    {section.label}
                                    <span
                                        aria-hidden="true"
                                        className={`absolute inset-x-0 bottom-0.5 h-[1.5px] origin-left bg-[#E00D42] transition-[opacity,transform,background-color] duration-150 ${
                                            isActive
                                                ? 'scale-x-100 opacity-100'
                                                : 'scale-x-0 opacity-0'
                                        }`}
                                    />
                                </button>
                            );
                        })}
                    </nav>

                    <div className="hidden md:flex items-center gap-2.5">
                        <a
                            href={getDomainUrl('seller', '/login')}
                            className="inline-flex min-h-[40px] items-center rounded-[9px] border border-white/20 bg-[#0A0C12]/60 px-4 text-[14px] font-medium whitespace-nowrap text-white transition-[background-color,border-color] duration-150 hover:border-white/35 hover:bg-[#0A0C12]/85"
                        >
                            Sign in
                        </a>
                        <a
                            href={getDomainUrl('seller', '/register')}
                            className="seller-btn-crimson seller-btn-sm whitespace-nowrap"
                        >
                            Open your shop
                        </a>
                    </div>

                    <button
                        type="button"
                        aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                        aria-expanded={mobileOpen}
                        aria-controls="seller-mobile-drawer"
                        onClick={() => setMobileOpen((prev) => !prev)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/20 bg-[#0A0C12]/65 text-white transition-colors duration-150 md:hidden"
                    >
                        {mobileOpen ? (
                            <X className="h-5 w-5" aria-hidden="true" />
                        ) : (
                            <Menu className="h-5 w-5" aria-hidden="true" />
                        )}
                    </button>
                </div>
            </header>

            {mobileOpen && (
                <div
                    id="seller-mobile-drawer"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Navigation menu"
                    className="fixed inset-0 z-50 md:hidden"
                >
                    <button
                        type="button"
                        aria-label="Close navigation menu"
                        className="absolute inset-0 bg-[#0A0C12]/70 backdrop-blur-sm"
                        onClick={() => setMobileOpen(false)}
                    />
                    <div className="relative flex w-full flex-col border-b border-white/10 bg-[#0E111A] px-5 pb-6 pt-4 text-[#F8F9FC]">
                        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                            <div className="flex items-center gap-2.5">
                                <BagooLogo className="h-[26px] w-[26px]" rounded="rounded-[6px]" />
                                <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[#F8F9FC]">
                                    Bagoo<span className="text-[#E00D42]">PH</span>
                                </span>
                            </div>
                            <button
                                type="button"
                                aria-label="Close menu"
                                onClick={() => setMobileOpen(false)}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/20 text-[#F8F9FC]"
                            >
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="mt-3 flex flex-col gap-0.5">
                            {sections.map((section) => (
                                <button
                                    key={section.id}
                                    type="button"
                                    onClick={() => handleSelect(section.id)}
                                    className={`flex min-h-[48px] items-center rounded-[10px] px-3 text-left text-[16px] font-medium transition-colors ${
                                        activeId === section.id
                                            ? 'bg-[#E00D42]/15 text-[#FF4D79]'
                                            : 'text-white/90 hover:bg-white/[0.06]'
                                    }`}
                                >
                                    {section.label}
                                </button>
                            ))}
                        </div>

                        <div className="mt-4 flex flex-col gap-2.5 border-t border-white/10 pt-4">
                            <a
                                href={getDomainUrl('seller', '/register')}
                                className="seller-btn-crimson w-full whitespace-nowrap"
                            >
                                Open your shop
                            </a>
                            <a
                                href={getDomainUrl('seller', '/login')}
                                className="seller-btn-outline w-full whitespace-nowrap"
                            >
                                Sign in
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
