import React, { useEffect, useRef } from 'react';

interface AsciiHorizonCanvasProps {
    className?: string;
}

const GLYPHS = ' .·:-=+*#%@';

/**
 * Full-bleed procedural horizon shader combining a luminous crimson/rose
 * planetary atmospheric arc with a moving 3D perspective ASCII grid below.
 * Pure 2D canvas, DPR-scaled, pointer-reactive, and reduced-motion aware.
 */
export default function AsciiHorizonCanvas({ className = '' }: AsciiHorizonCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const pointerRef = useRef({ x: 0.5, y: 0.55, targetX: 0.5, targetY: 0.55, active: false });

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
        const startTime = performance.now();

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
            pointerRef.current.targetX = (e.clientX - rect.left) / rect.width;
            pointerRef.current.targetY = (e.clientY - rect.top) / rect.height;
            pointerRef.current.active = true;
        };

        const handlePointerLeave = () => {
            pointerRef.current.active = false;
            pointerRef.current.targetX = 0.5;
            pointerRef.current.targetY = 0.55;
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: true });
        document.addEventListener('pointerleave', handlePointerLeave);

        const render = (now: number) => {
            const t = reducedMotion ? 0 : (now - startTime) * 0.001;

            // Smooth pointer interpolation
            pointerRef.current.x += (pointerRef.current.targetX - pointerRef.current.x) * 0.06;
            pointerRef.current.y += (pointerRef.current.targetY - pointerRef.current.y) * 0.06;
            const px = pointerRef.current.x;
            const py = pointerRef.current.y;

            ctx.clearRect(0, 0, width, height);

            // 1. Soft atmospheric radial bloom behind the horizon crest
            const cx = width * (0.5 + (px - 0.5) * 0.04);
            const planetRadius = Math.max(width * 0.92, height * 1.35);
            const crestY = height * 0.69;
            const planetCenterY = crestY + planetRadius;

            // Upper atmospheric glow halo
            const haloGrad = ctx.createRadialGradient(
                cx,
                crestY + 12,
                0,
                cx,
                crestY + 12,
                Math.max(width * 0.58, 420)
            );
            haloGrad.addColorStop(0, 'rgba(255, 228, 236, 0.34)');
            haloGrad.addColorStop(0.16, 'rgba(224, 13, 66, 0.36)');
            haloGrad.addColorStop(0.45, 'rgba(140, 14, 52, 0.16)');
            haloGrad.addColorStop(1, 'rgba(5, 6, 8, 0)');
            ctx.fillStyle = haloGrad;
            ctx.fillRect(0, 0, width, height);

            // 2. Dark planetary body silhouette masking below the crest
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, planetCenterY, planetRadius, Math.PI * 1.15, Math.PI * 1.85);
            ctx.lineTo(width + 100, height + 100);
            ctx.lineTo(-100, height + 100);
            ctx.closePath();

            const bodyGrad = ctx.createLinearGradient(0, crestY, 0, height);
            bodyGrad.addColorStop(0, 'rgba(28, 8, 16, 0.94)');
            bodyGrad.addColorStop(0.25, 'rgba(10, 7, 11, 0.97)');
            bodyGrad.addColorStop(1, 'rgba(5, 6, 8, 1)');
            ctx.fillStyle = bodyGrad;
            ctx.fill();

            // Razor-bright horizon rim line
            ctx.beginPath();
            ctx.arc(cx, planetCenterY, planetRadius, Math.PI * 1.18, Math.PI * 1.82);
            ctx.strokeStyle = 'rgba(255, 230, 238, 0.92)';
            ctx.lineWidth = 2.2;
            ctx.shadowColor = '#E00D42';
            ctx.shadowBlur = 24;
            ctx.stroke();

            // Secondary softer crimson rim
            ctx.beginPath();
            ctx.arc(cx, planetCenterY, planetRadius + 2, Math.PI * 1.16, Math.PI * 1.84);
            ctx.strokeStyle = 'rgba(224, 13, 66, 0.72)';
            ctx.lineWidth = 5;
            ctx.shadowColor = '#E00D42';
            ctx.shadowBlur = 38;
            ctx.stroke();
            ctx.restore();

            // 3. Procedural ASCII field: sparse cosmic dust above + moving 3D perspective grid below
            const cellW = width < 640 ? 13 : 15;
            const cellH = width < 640 ? 16 : 18;
            const cols = Math.ceil(width / cellW);
            const rows = Math.ceil(height / cellH);

            ctx.font = `500 ${width < 640 ? 10 : 11}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            for (let r = 0; r < rows; r++) {
                const y = (r + 0.5) * cellH;
                const ny = y / height;

                // Keep upper headline space pristine
                if (ny < 0.36) continue;

                for (let c = 0; c < cols; c++) {
                    const x = (c + 0.5) * cellW;
                    const nx = x / width;

                    // Distance from planetary arc
                    const dxC = x - cx;
                    const dyC = y - planetCenterY;
                    const distFromArc = Math.sqrt(dxC * dxC + dyC * dyC) - planetRadius;
                    // distFromArc > 0 is above the horizon; < 0 is inside/below the planet surface

                    let intensity = 0;
                    let isGrid = false;

                    if (distFromArc >= -4 && distFromArc < 140) {
                        // Atmospheric ASCII corona just above the glowing crest
                        const corona = Math.exp(-Math.pow(Math.max(0, distFromArc) / 48, 2));
                        const shimmer = 0.5 + 0.5 * Math.sin(nx * 18 + t * 0.8 + ny * 9);
                        const edgeFade = Math.max(0, 1 - Math.pow((nx - 0.5) / 0.52, 2));
                        intensity = corona * (0.28 + 0.42 * shimmer) * edgeFade;
                    } else if (distFromArc < -4) {
                        // Perspective 3D wireframe terrain grid below the horizon
                        isGrid = true;
                        const depth = Math.max(8, -distFromArc) / (height * 0.35);
                        const perspX = (nx - 0.5 + (px - 0.5) * 0.03) / (depth + 0.14);
                        const perspZ = 1.65 / (depth + 0.08) + t * 0.9;

                        const meridian = Math.pow(Math.abs(Math.sin(perspX * 3.4)), 14);
                        const parallel = Math.pow(Math.abs(Math.sin(perspZ * 1.45)), 16);
                        const nodePulse = meridian * parallel * 1.5;

                        const radialFade = Math.max(0, 1 - Math.pow((nx - 0.5) / 0.55, 2));
                        const depthFade = Math.exp(-depth * 2.2);
                        intensity = Math.min(1, (meridian * 0.55 + parallel * 0.55 + nodePulse) * radialFade * depthFade);
                    }

                    // Interactive cursor illumination
                    if (pointerRef.current.active) {
                        const pdx = nx - px;
                        const pdy = (ny - py) * 0.7;
                        const pGlow = Math.exp(-(pdx * pdx + pdy * pdy) / 0.018) * 0.38;
                        intensity = Math.min(1, intensity + pGlow);
                    }

                    if (intensity < 0.08) continue;

                    const glyphIdx = Math.min(GLYPHS.length - 1, Math.floor(intensity * GLYPHS.length));
                    const ch = GLYPHS[glyphIdx];
                    if (ch === ' ') continue;

                    if (!isGrid && intensity > 0.52) {
                        ctx.fillStyle = `rgba(255, 214, 226, ${Math.min(0.85, intensity)})`;
                    } else if (isGrid && intensity > 0.55) {
                        ctx.fillStyle = `rgba(255, 160, 184, ${Math.min(0.82, intensity)})`;
                    } else if (isGrid) {
                        ctx.fillStyle = `rgba(224, 13, 66, ${Math.min(0.62, intensity * 0.95)})`;
                    } else {
                        ctx.fillStyle = `rgba(224, 13, 66, ${Math.min(0.48, intensity * 0.85)})`;
                    }

                    ctx.fillText(ch, x, y);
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
