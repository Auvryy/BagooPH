import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Head } from '@inertiajs/react';
import '../../../css/seller-landing.css';
import SellerLandingLoader from '@/Components/Seller/Landing/SellerLandingLoader';
import SellerLandingNav, { type NavTheme } from '@/Components/Seller/Landing/SellerLandingNav';
import HeroSection from '@/Components/Seller/Landing/HeroSection';
import DashboardShowcaseSection from '@/Components/Seller/Landing/DashboardShowcaseSection';
import HorizontalFeatureShowcase, {
    type SellerFeatureSlide,
} from '@/Components/Seller/Landing/HorizontalFeatureShowcase';
import WaterGlassFooterSection from '@/Components/Seller/Landing/WaterGlassFooterSection';

const DASHBOARD_IMAGE = '/images/seller-landing/dashboard.webp';

const NAV_SECTIONS = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'features', label: 'Portal' },
    { id: 'get-started', label: 'Get started' },
];

const FEATURE_SLIDES: SellerFeatureSlide[] = [
    {
        id: 'orders',
        title: 'Orders',
        description: 'Confirm, print A6 waybills, and dispatch.',
        imageSrc: '/images/seller-landing/orders.webp',
        imageAlt: 'BagooPH Seller Orders page showing incoming orders and dispatch queue',
    },
    {
        id: 'products',
        title: 'Products',
        description: 'Manage stock, variants, pricing, and tags.',
        imageSrc: '/images/seller-landing/products.webp',
        imageAlt: 'BagooPH Seller Products page listing shop catalog and stock levels',
    },
    {
        id: 'reports',
        title: 'Sales report',
        description: 'Track 90% net sales and commissions.',
        imageSrc: '/images/seller-landing/reports.webp',
        imageAlt: 'BagooPH Seller Sales report showing completed sales and 90 percent seller share',
    },
    {
        id: 'messages',
        title: 'Messages',
        description: 'Answer buyers with live order context.',
        imageSrc: '/images/seller-landing/messages.webp',
        imageAlt: 'BagooPH Seller Messages inbox with a live buyer conversation',
    },
];

export default function Landing() {
    const scrollProgressRef = useRef<number>(0);
    const [revealed, setRevealed] = useState(false);
    const [loaderDone, setLoaderDone] = useState(false);
    const [navTheme, setNavTheme] = useState<NavTheme>('transparent');
    const [activeSectionId, setActiveSectionId] = useState<string>('');

    const handleRevealStart = useCallback(() => {
        setRevealed(true);
    }, []);

    const handleLoaderComplete = useCallback(() => {
        setLoaderDone(true);
    }, []);

    useEffect(() => {
        let raf = 0;

        const update = () => {
            const scrollY = window.scrollY;
            const docHeight = Math.max(
                1,
                document.documentElement.scrollHeight - window.innerHeight,
            );
            scrollProgressRef.current = Math.min(1, Math.max(0, scrollY / docHeight));

            const heroEl = document.getElementById('hero');
            const footerEl = document.getElementById('get-started');
            const featuresEl = document.getElementById('features');
            const dashboardEl = document.getElementById('dashboard');

            let nextTheme: NavTheme = 'solid';
            if (heroEl && heroEl.getBoundingClientRect().bottom > 180) {
                nextTheme = 'transparent';
            }
            if (footerEl) {
                const footerRect = footerEl.getBoundingClientRect();
                // Stay transparent over the water-glass footer so the flowing glass shows through.
                if (footerRect.top + Math.round(footerRect.height * 0.14) <= 72) {
                    nextTheme = 'transparent';
                }
            }
            setNavTheme(nextTheme);

            const probeY = window.innerHeight * 0.35;
            if (footerEl && footerEl.getBoundingClientRect().top <= probeY) {
                setActiveSectionId('get-started');
            } else if (featuresEl && featuresEl.getBoundingClientRect().top <= probeY) {
                setActiveSectionId('features');
            } else if (dashboardEl && dashboardEl.getBoundingClientRect().top <= probeY) {
                setActiveSectionId('dashboard');
            } else {
                setActiveSectionId('');
            }

            raf = 0;
        };

        const onScroll = () => {
            if (!raf) raf = requestAnimationFrame(update);
        };

        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            if (raf) cancelAnimationFrame(raf);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, []);

    const handleNavigate = useCallback((id: string) => {
        const el = document.getElementById(id);
        if (!el) return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (id === 'get-started') {
            window.scrollTo({
                top: document.documentElement.scrollHeight - window.innerHeight,
                behavior: reduced ? 'auto' : 'smooth',
            });
            return;
        }
        el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }, []);

    return (
        <div className="seller-landing-root selection:bg-[#E00D42] selection:text-white">
            <Head title="BagooPH Seller" />

            {!loaderDone && (
                <SellerLandingLoader
                    preloadSrc={DASHBOARD_IMAGE}
                    onRevealStart={handleRevealStart}
                    onComplete={handleLoaderComplete}
                />
            )}

            <SellerLandingNav
                sections={NAV_SECTIONS}
                activeId={activeSectionId}
                theme={navTheme}
                visible={revealed}
                onNavigate={handleNavigate}
            />

            <main>
                <HeroSection revealed={revealed} scrollRef={scrollProgressRef} />
                <DashboardShowcaseSection imageSrc={DASHBOARD_IMAGE} />
                <HorizontalFeatureShowcase slides={FEATURE_SLIDES} />
                <WaterGlassFooterSection scrollRef={scrollProgressRef} />
            </main>
        </div>
    );
}
