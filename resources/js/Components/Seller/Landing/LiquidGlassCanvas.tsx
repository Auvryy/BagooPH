import React, { useEffect, useRef } from 'react';
import {
    LIQUID_GLASS_FRAGMENT_SOURCE,
    LIQUID_GLASS_VERTEX_SOURCE,
} from './liquidGlass.frag';

export type LiquidGlassMode = 'full' | 'hero-right' | 'footer-full';

interface LiquidGlassCanvasProps {
    mode?: LiquidGlassMode;
    speed?: number;
    scrollRef?: React.MutableRefObject<number>;
    className?: string;
    active?: boolean;
}

const MODE_TO_UNIFORM: Record<LiquidGlassMode, number> = {
    full: 0.0,
    'hero-right': 1.0,
    'footer-full': 2.0,
};

function startWebGLGlass(
    gl: WebGL2RenderingContext,
    canvas: HTMLCanvasElement,
    modeValue: number,
    speed: number,
    scrollRef?: React.MutableRefObject<number>,
    isVisibleRef?: React.MutableRefObject<boolean>,
): (() => void) | undefined {
    const program = gl.createProgram();
    if (!program) return undefined;

    const shaderSpecs: ReadonlyArray<readonly [number, string]> = [
        [gl.VERTEX_SHADER, LIQUID_GLASS_VERTEX_SOURCE],
        [gl.FRAGMENT_SHADER, LIQUID_GLASS_FRAGMENT_SOURCE],
    ];

    for (const [type, source] of shaderSpecs) {
        const shader = gl.createShader(type);
        if (!shader) {
            gl.deleteProgram(program);
            return undefined;
        }
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            gl.deleteShader(shader);
            gl.deleteProgram(program);
            return undefined;
        }
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }

    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return undefined;
    }

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const timeLoc = gl.getUniformLocation(program, 'time');
    const resolutionLoc = gl.getUniformLocation(program, 'resolution');
    const scrollLoc = gl.getUniformLocation(program, 'uScroll');
    const maskModeLoc = gl.getUniformLocation(program, 'uMaskMode');

    gl.uniform1f(maskModeLoc, modeValue);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let elapsed = 0;
    let previous = performance.now();
    let disposed = false;

    const draw = (now: number) => {
        if (disposed || gl.isContextLost()) return;
        const delta = Math.min(0.08, Math.max(0, (now - previous) / 1000));
        previous = now;

        const visible = isVisibleRef ? isVisibleRef.current : true;
        if (visible) {
            elapsed += delta;
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform1f(timeLoc, elapsed * speed);
            gl.uniform1f(scrollLoc, scrollRef ? scrollRef.current : 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        if (!reducedMotion.matches) {
            frame = requestAnimationFrame(draw);
        }
    };

    const refresh = () => {
        cancelAnimationFrame(frame);
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return;

        const scale = Math.min(
            window.devicePixelRatio || 1,
            Math.sqrt(1_600_000 / Math.max(1, width * height)),
        );
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(resolutionLoc, canvas.width, canvas.height);
        previous = performance.now();
        draw(previous);
    };

    const observer = new ResizeObserver(refresh);
    observer.observe(canvas);
    reducedMotion.addEventListener('change', refresh);
    refresh();
    canvas.dataset.live = '';

    return () => {
        disposed = true;
        cancelAnimationFrame(frame);
        observer.disconnect();
        reducedMotion.removeEventListener('change', refresh);
        gl.useProgram(null);
        gl.deleteProgram(program);
        delete canvas.dataset.live;
    };
}

export default function LiquidGlassCanvas({
    mode = 'full',
    speed = 0.78,
    scrollRef,
    className = '',
    active = true,
}: LiquidGlassCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isVisibleRef = useRef<boolean>(active);

    useEffect(() => {
        isVisibleRef.current = active;
    }, [active]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const gl = canvas.getContext('webgl2', {
            antialias: false,
            depth: false,
            alpha: true,
            premultipliedAlpha: true,
            powerPreference: 'default',
        });
        if (!gl) return;

        const modeValue = MODE_TO_UNIFORM[mode];
        let dispose: (() => void) | undefined;

        const io = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (entry) {
                    isVisibleRef.current = active && entry.isIntersecting;
                }
            },
            { threshold: 0.01 },
        );
        io.observe(canvas);

        const start = () => {
            if (!gl.isContextLost()) {
                dispose = startWebGLGlass(gl, canvas, modeValue, speed, scrollRef, isVisibleRef);
            }
        };

        const handleLost = (event: Event) => {
            event.preventDefault();
            dispose?.();
            dispose = undefined;
        };

        canvas.addEventListener('webglcontextlost', handleLost);
        canvas.addEventListener('webglcontextrestored', start);
        start();

        return () => {
            io.disconnect();
            canvas.removeEventListener('webglcontextlost', handleLost);
            canvas.removeEventListener('webglcontextrestored', start);
            dispose?.();
        };
    }, [mode, speed, scrollRef, active]);

    const fallbackClass =
        mode === 'hero-right'
            ? 'seller-liquid-fallback-hero'
            : mode === 'footer-full'
              ? 'seller-liquid-fallback-footer'
              : 'seller-liquid-fallback-full';

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={`seller-liquid-canvas block h-full w-full ${fallbackClass} ${className}`}
        />
    );
}
