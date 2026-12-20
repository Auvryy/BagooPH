import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface ChapterItem {
    id: string;
    index: string;
    label: string;
    theme: 'dark' | 'light';
}

interface FloatingChapterDockProps {
    chapters: ChapterItem[];
    activeId: string;
}

export default function FloatingChapterDock({ chapters, activeId }: FloatingChapterDockProps) {
    const [menuOpen, setMenuOpen] = useState(false);

    const activeIdx = Math.max(
        0,
        chapters.findIndex((c) => c.id === activeId)
    );
    const active = chapters[activeIdx] ?? chapters[0];
    const isLight = active.theme === 'light';

    const scrollTo = (id: string) => {
        const el = document.getElementById(id);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        setMenuOpen(false);
    };

    const goPrev = () => {
        const prev = chapters[Math.max(0, activeIdx - 1)];
        if (prev) scrollTo(prev.id);
    };

    const goNext = () => {
        const next = chapters[Math.min(chapters.length - 1, activeIdx + 1)];
        if (next) scrollTo(next.id);
    };

    return (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 flex flex-col items-center">
            <AnimatePresence>
                {menuOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className={`mb-2.5 w-56 rounded-[18px] border p-1.5 shadow-2xl backdrop-blur-xl ${
                            isLight
                                ? 'border-black/10 bg-white/90 text-[#111216]'
                                : 'border-white/15 bg-[#121218]/90 text-white'
                        }`}
                    >
                        {chapters.map((ch) => {
                            const selected = ch.id === active.id;
                            return (
                                <button
                                    key={ch.id}
                                    type="button"
                                    onClick={() => scrollTo(ch.id)}
                                    className={`w-full flex items-center justify-between rounded-[12px] px-3 py-2 text-[12px] transition ${
                                        selected
                                            ? isLight
                                                ? 'bg-[#111216] text-white font-medium'
                                                : 'bg-white text-zinc-950 font-medium'
                                            : isLight
                                              ? 'text-zinc-600 hover:bg-black/5'
                                              : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                                    }`}
                                >
                                    <span>{ch.label}</span>
                                    <span className="font-mono text-[10px] opacity-70">{ch.index}</span>
                                </button>
                            );
                        })}
                    </motion.div>
                )}
            </AnimatePresence>

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.9, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className={`flex items-center gap-1 rounded-full border px-1.5 py-1.5 backdrop-blur-xl transition-colors duration-300 shadow-[0_12px_36px_rgba(0,0,0,0.28)] ${
                    isLight
                        ? 'border-black/10 bg-white/85 text-[#111216]'
                        : 'border-white/12 bg-[#121218]/80 text-white'
                }`}
            >
                <button
                    type="button"
                    onClick={goPrev}
                    disabled={activeIdx === 0}
                    aria-label="Previous section"
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition disabled:opacity-30 ${
                        isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'
                    }`}
                >
                    <ChevronLeft className="h-3.5 w-3.5" />
                </button>

                <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    className={`flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-medium transition ${
                        isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'
                    }`}
                >
                    <span className="h-2 w-2 rounded-full bg-[#E00D42]" />
                    <span className="font-semibold tracking-tight">BagooPH</span>
                    <span className="opacity-35">/</span>
                    <span className="font-mono text-[11px] opacity-80">{active.label}</span>
                </button>

                <button
                    type="button"
                    onClick={goNext}
                    disabled={activeIdx === chapters.length - 1}
                    aria-label="Next section"
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition disabled:opacity-30 ${
                        isLight ? 'hover:bg-black/5' : 'hover:bg-white/10'
                    }`}
                >
                    <ChevronRight className="h-3.5 w-3.5" />
                </button>
            </motion.div>
        </div>
    );
}
