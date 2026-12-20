import React, { useEffect, useRef } from 'react';

interface AsciiHorizonCanvasProps {
    className?: string;
}

const GLYPHS = ' .·:-=+*#%@';

/**
 * Interactive procedural ASCII perspective horizon rendered on a 2D canvas.
 * Evokes a deep-space crimson horizon arc using crisp typographic density glyphs
 * without WebGL overhead. Respects prefers-reduced-motion.
 */
export default function AsciiHorizonCanvas({ className = '' }: AsciiHorizonCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const pointerRef = useRef({ x: 0.5, y: 0.65, active: false });

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        let reducedMotion = mediaQuery.matches;
        const onMotionChange = (e: MediaQueryListEvent) => {
            reducedMotion = e.matches;
        };
        mediaQuery.addEventListener('change', onMotionChange);

        let width = 0;
        let height = 0;
        let dpr = 1;
        let rafId = 0;
        let startTime = performance.now();

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = Math.max(1, Math.floor(rect.width));
            height = Math.max(1, Math.floor(rect.height));
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        resize();
        window.addEventListener('resize', resize);

        const handlePointerMove = (e: PointerEvent) => {
            const rect = canvas.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            pointerRef.current.x = (e.clientX - rect.left) / rect.width;
            pointerRef.current.y = (e.clientY - rect.top) / rect.height;
            pointerRef.current.active = true;
        };

        const handlePointerLeave = () => {
            pointerRef.current.active = false;
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: true });
        document.addEventListener('pointerleave', handlePointerLeave);

        const render = (now: number) => {
            const t = reducedMotion ? 0 : (now - startTime) * 0.001;
            ctx.clearRect(0, 0, width, height);

            // Responsive glyph grid cell sizing
            const cellW = width < 640 ? 12 : 14;
            const cellH = width < 640 ? 15 : 17;
            const cols = Math.ceil(width / cellW);
            const rows = Math.ceil(height / cellH);

            ctx.font = `500 ${width < 640 ? 10 : 11}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const px = pointerRef.current.x;
            const py = pointerRef.current.y;

            // Curved horizon center sits in the lower-middle of the hero stage
            const horizonBaseY = 0.72;
            const arcRadius = 0.68;

            for (let r = 0; r < rows; r++) {
                const ny = (r + 0.5) / rows;
                // Skip very top rows where headline sits for ultra-clean contrast
                if (ny < 0.06) continue;

                for (let c = 0; c < cols; c++) {
                    const nx = (c + 0.5) / cols;
                    const dx = (nx - 0.5) * 1.45;

                    // Parabolic/orbital horizon curve
                    const curveY = horizonBaseY - Math.max(0, arcRadius - dx * dx * 1.42) * 0.24;
                    const distFromArc = ny - curveY;

                    // Sharp atmospheric ridge right at the horizon arc
                    const ridge = Math.exp(-Math.pow(distFromArc / 0.032, 2));
                    // Upper ambient halo above the arc
                    const halo = distFromArc < 0 ? Math.exp(-Math.pow(distFromArc / 0.16, 2)) * 0.52 : 0;
                    // Perspective terrain grid fading down below the arc
                    let gridWave = 0;
                    if (distFromArc > 0) {
                        const depth = Math.max(0.02, distFromArc);
                        const perspX = (nx - 0.5) / (depth + 0.16);
                        const flowZ = 1.8 / (depth + 0.08) + t * 1.15;
                        const latLines = Math.pow(Math.abs(Math.sin(perspX * 3.1)), 12);
                        const lonLines = Math.pow(Math.abs(Math.sin(flowZ * 1.5)), 14);
                        const fade = Math.exp(-depth * 4.2) * (1 - Math.abs(nx - 0.5) * 1.45);
                        gridWave = Math.max(0, (latLines + lonLines) * fade * 0.78);
                    }

                    // Gentle organic ripple drift across the arc
                    const drift = Math.sin(nx * 10.0 + t * 0.9) * Math.cos(ny * 8.0 - t * 0.6) * 0.09;

                    // Subtle pointer illumination
                    let pointerGlow = 0;
                    if (pointerRef.current.active) {
                        const pdx = nx - px;
                        const pdy = (ny - py) * 0.72;
                        pointerGlow = Math.exp(-(pdx * pdx + pdy * pdy) / 0.026) * 0.45;
                    }

                    // Edge vignette keeps sides calm
                    const vignetteX = Math.max(0, 1 - Math.pow((nx - 0.5) / 0.58, 2));
                    const intensity = Math.max(0, Math.min(1, (ridge * 0.95 + halo + gridWave + pointerGlow + drift * (ridge + halo)) * vignetteX));

                    if (intensity < 0.09) continue;

                    const glyphIdx = Math.min(GLYPHS.length - 1, Math.floor(intensity * GLYPHS.length));
                    const ch = GLYPHS[glyphIdx];
                    if (ch === ' ') continue;

                    // Palette blends deep ember crimson (#E00D42) into hot rose-white core on the ridge
                    if (intensity > 0.78 && ridge > 0.45) {
                        ctx.fillStyle = `rgba(255, 224, 232, ${Math.min(0.95, intensity)})`;
                    } else if (intensity > 0.46) {
                        ctx.fillStyle = `rgba(224, 13, 66, ${Math.min(0.88, intensity * 0.95)})`;
                    } else if (distFromArc > 0.01) {
                        ctx.fillStyle = `rgba(180, 38, 72, ${Math.min(0.65, intensity * 0.9)})`;
                    } else {
                        ctx.fillStyle = `rgba(196, 130, 148, ${Math.min(0.55, intensity * 0.85)})`;
                    }

                    ctx.fillText(ch, (c + 0.5) * cellW, (r + 0.5) * cellH);
                }
            }

            if (!reducedMotion) {
                rafId = requestAnimationFrame(render);
            }
        };

        rafId = requestAnimationFrame(render);

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', resize);
            window.removeEventListener('pointermove', handlePointerMove);
            document.removeEventListener('pointerleave', handlePointerLeave);
            mediaQuery.removeEventListener('change', onMotionChange);
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={`w-full h-full block pointer-events-none select-none ${className}`}
        />
    );
}
