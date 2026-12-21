import React, { useEffect, useRef } from 'react';

export type IntroPhase = 'loading' | 'morph' | 'wipe' | 'settled';

interface SellerCinemaStageProps {
    scrollProgressRef: React.MutableRefObject<number>;
    phaseRef: React.MutableRefObject<IntroPhase>;
    onLoadProgress: (progress: number) => void;
    onReady: () => void;
    onPhaseChange: (phase: IntroPhase) => void;
    onWebGLFallback: () => void;
    instantSkip: boolean;
}

declare global {
    interface Window {
        __sellerStageDebug?: {
            setScroll: (p: number) => void;
            setIntroFrame: (phase: IntroPhase, progress01: number) => void;
            getState: () => {
                ready: boolean;
                phase: IntroPhase;
                scroll: number;
                drawCalls: number;
                engine: string;
            };
        };
    }
}

const PLATE_URLS = {
    truckStudio: '/images/seller-landing/truck-studio.webp',
    truckCutout: '/images/seller-landing/truck-cutout.webp',
    hero: '/images/seller-landing/hero-birdseye.webp',
    pickup: '/images/seller-landing/pickup-courier.webp',
    parcel: '/images/seller-landing/parcel-showcase.webp',
    doorstep: '/images/seller-landing/doorstep-delivery.webp',
    roof: '/images/seller-landing/roof-sky-footer.webp',
} as const;

type PlateKey = keyof typeof PLATE_URLS;

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform sampler2D uTruckCutout;

uniform vec2 uRes;
uniform float uTime;
uniform float uMode;        // 0 = loading, 1 = morph, 2 = wipe, 3 = scroll, 4 = roof tilt
uniform float uTransition;  // 0..1 progress within active mode
uniform float uScroll;      // 0..1 overall normalized scroll
uniform vec2 uPointer;      // damped -1..1 pointer offset
uniform float uPortrait;    // 0 = desktop, 1 = mobile portrait

uniform vec2 uFocusA;       // focal anchor in texture A (0..1, top-down y)
uniform vec2 uFocusB;       // focal anchor in texture B (0..1, top-down y)
uniform vec2 uPortraitFocusA; // explicit portrait focal center for plate A
uniform vec2 uPortraitFocusB; // explicit portrait focal center for plate B
uniform float uZoomA;       // active zoom on plate A
uniform float uZoomB;       // active zoom on plate B
uniform float uLeftVeil;    // adaptive alabaster readability veil strength (0..1)
uniform float uSkyAlive;    // subtle sky cloud breeze on roof finale (0..1)

const float TEX_ASPECT = 1344.0 / 756.0;

// Smooth cover-fit UV mapper with focal-point anchoring, overscan for parallax, and tailored portrait framing.
vec2 mapCoverUV(vec2 screenUv, vec2 focusDesktop, vec2 focusPortrait, float zoom, vec2 panOffset) {
    vec2 suv = vec2(screenUv.x, 1.0 - screenUv.y);
    float viewAspect = uRes.x / max(uRes.y, 1.0);

    vec2 scale = vec2(1.0);
    if (viewAspect > TEX_ASPECT) {
        scale.y = TEX_ASPECT / viewAspect;
    } else {
        scale.x = viewAspect / TEX_ASPECT;
    }

    // Slight overscan on desktop for parallax; zoomed & anchored on mobile portrait so lower-half subjects lift cleanly above text
    float baseOverscan = mix(1.035, 1.24, uPortrait);
    float z = max(zoom, 1.0) * baseOverscan;
    vec2 centered = (suv - 0.5) * (scale / z);

    vec2 desktopAnchor = mix(vec2(0.5, 0.5), focusDesktop, clamp((zoom - 1.0) * 1.15, 0.0, 0.92));
    vec2 anchor = mix(desktopAnchor, focusPortrait, uPortrait);

    // Clamp anchor so framing never reveals out-of-bounds texture edges
    vec2 halfExtent = 0.5 * (scale / z);
    vec2 minAnchor = min(vec2(0.5), halfExtent + vec2(0.002));
    vec2 maxAnchor = max(vec2(0.5), vec2(1.0) - halfExtent - vec2(0.002));
    anchor = clamp(anchor, minAnchor, maxAnchor);

    vec2 uv = anchor + centered + panOffset;
    return clamp(uv, vec2(0.001), vec2(0.999));
}

// Architectural crystal fluted-glass refraction (subtle dispersion & pearlescent vertical lens sheen)
vec3 sampleFlutedGlass(sampler2D tex, vec2 baseUv, float strength, float dispersionScale, float ribFreq, float phaseShift) {
    if (strength <= 0.0002) {
        return texture2D(tex, baseUv).rgb;
    }
    float xPhase = vUv.x * ribFreq + phaseShift;
    float flute = fract(xPhase) * 2.0 - 1.0;
    float curve = flute * (1.0 - 0.32 * flute * flute);
    float offset = curve * strength;

    float disp = strength * dispersionScale;
    vec2 uvR = clamp(baseUv + vec2(offset + disp, 0.0), vec2(0.001), vec2(0.999));
    vec2 uvG = clamp(baseUv + vec2(offset, 0.0), vec2(0.001), vec2(0.999));
    vec2 uvB = clamp(baseUv + vec2(offset - disp, 0.0), vec2(0.001), vec2(0.999));

    vec3 col = vec3(
        texture2D(tex, uvR).r,
        texture2D(tex, uvG).g,
        texture2D(tex, uvB).b
    );

    // Soft glass ridge highlight & delicate internal optical depth
    float edgeHighlight = pow(abs(flute), 4.0) * clamp(strength * 4.5, 0.0, 0.16);
    float innerShade = (1.0 - abs(flute)) * clamp(strength * 1.1, 0.0, 0.045);
    col = col * (1.0 - innerShade) + vec3(0.99, 0.99, 1.0) * edgeHighlight;
    return col;
}

// Aspect-preserving contain UV for the studio truck plate (unclipped on both desktop and phone)
vec2 mapTruckStudioUV(vec2 screenUv, float zoom, vec2 focus, float shiftX, float pitchRad) {
    vec2 suv = vec2(screenUv.x, 1.0 - screenUv.y);
    float viewAspect = uRes.x / max(uRes.y, 1.0);

    float fitScale = (viewAspect < TEX_ASPECT)
        ? (TEX_ASPECT / viewAspect) * 0.92
        : 1.04;

    vec2 p = suv - vec2(0.5 + shiftX, 0.5);
    float c = cos(pitchRad);
    float s = sin(pitchRad);
    p = vec2(p.x * c - p.y * s / viewAspect, p.x * s * viewAspect + p.y * c);

    vec2 scaled = vec2(
        p.x * (viewAspect / TEX_ASPECT) * fitScale,
        p.y * fitScale
    ) / max(zoom, 0.001);

    return focus + scaled;
}

void main() {
    // MODE 0: Pure crisp white studio preloader canvas
    if (uMode < 0.5) {
        gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
        return;
    }

    // MODE 1: Beat 1 — Macro camera pull-back from exact BagooPH emblem onto the full studio 3D truck!
    if (uMode < 1.5) {
        float t = clamp(uTransition, 0.0, 1.0);
        float ease = 1.0 - pow(1.0 - t, 3.2);
        vec2 emblemCenter = vec2(0.3631, 0.4074);
        vec2 truckCenter = vec2(0.50, 0.52);

        float zoom = mix(3.15, 1.0, ease);
        vec2 focus = mix(emblemCenter, truckCenter, ease);
        vec2 uv = mapTruckStudioUV(vUv, zoom, focus, 0.0, 0.0);

        vec3 col = vec3(1.0);
        if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
            col = texture2D(uTexA, uv).rgb;
        }
        gl_FragColor = vec4(col, 1.0);
        return;
    }

    // MODE 2: Beat 2 — Single 3D truck drives left->right pulling architectural crystal fluted-glass curtain!
    if (uMode < 2.5) {
        float t = clamp(uTransition, 0.0, 1.0);
        float drive = t < 0.5
            ? 4.0 * t * t * t
            : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;

        float shiftX = mix(0.0, 1.38, drive);
        float pitch = -sin(t * 3.14159265) * 0.010;

        float viewAspect = uRes.x / max(uRes.y, 1.0);
        float fitScale = (viewAspect < TEX_ASPECT) ? (TEX_ASPECT / viewAspect) * 0.92 : 1.04;
        float rearOffsetScreen = (0.115 - 0.50) / ((viewAspect / TEX_ASPECT) * fitScale);
        float rearBumperX = 0.5 + shiftX + rearOffsetScreen;

        float wipeEdge = mix(-0.08, 1.24, smoothstep(0.04, 0.96, drive));
        float activeEdge = max(wipeEdge, rearBumperX + 0.01);

        float heroZoom = mix(1.04, 1.0, smoothstep(0.0, 1.0, drive));
        vec2 heroUv = mapCoverUV(vUv, uFocusB, uPortraitFocusB, heroZoom, vec2(0.0));

        float ribbonWidth = 0.24;
        float distBehind = activeEdge - vUv.x;
        float inWorld = smoothstep(activeEdge + 0.018, activeEdge - 0.028, vUv.x);

        float bandNorm = clamp(distBehind / ribbonWidth, 0.0, 1.0);
        float fluteEnv = sin(bandNorm * 3.14159265) * step(0.0, distBehind) * step(distBehind, ribbonWidth);
        float settleFade = 1.0 - smoothstep(0.84, 1.0, t);
        float fluteStrength = fluteEnv * 0.020 * settleFade;

        // Refined architectural crystal refraction (whisper-subtle 0.075 prism edge, zero neon rainbow rings)
        vec3 heroCol = sampleFlutedGlass(uTexB, heroUv, fluteStrength, 0.075, 26.0, -t * 2.0);

        float edgeSheen = exp(-pow((distBehind - 0.03) / 0.06, 2.0)) * 0.28 * settleFade;
        heroCol = mix(heroCol, vec3(0.99, 0.985, 0.975), edgeSheen);

        vec3 bgCol = mix(vec3(1.0), heroCol, inWorld);

        vec2 tUv = mapTruckStudioUV(vUv, 1.0, vec2(0.50, 0.52), shiftX, pitch);
        if (tUv.x >= 0.0 && tUv.x <= 1.0 && tUv.y >= 0.0 && tUv.y <= 1.0) {
            vec4 truckPx = texture2D(uTruckCutout, tUv);
            bgCol = mix(bgCol, truckPx.rgb, truckPx.a);
        }

        gl_FragColor = vec4(bgCol, 1.0);
        return;
    }

    vec2 parA = vec2(uPointer.x * 0.010, uPointer.y * 0.007) * (1.0 - uPortrait);
    vec2 parB = vec2(uPointer.x * 0.012, uPointer.y * 0.008) * (1.0 - uPortrait);

    vec3 col;

    // MODE 4: Continuous upward camera tilt from Doorstep -> Upper Window -> Pitched Roof & Sky!
    if (uMode > 3.5) {
        float t = clamp(uTransition, 0.0, 1.0);
        float ease = t * t * (3.0 - 2.0 * t);

        vec2 uvDoor = mapCoverUV(vUv, uFocusA, uPortraitFocusA, mix(1.0, 1.07, ease), parA + vec2(0.0, -ease * 0.54));

        vec2 skyDrift = vec2(
            sin(uTime * 0.16 + vUv.y * 2.5) * 0.004 * smoothstep(0.32, 0.78, vUv.y) * uSkyAlive,
            0.0
        );
        vec2 uvRoof = mapCoverUV(vUv, uFocusB, uPortraitFocusB, mix(1.05, 1.0, ease), parB + vec2(0.0, (1.0 - ease) * 0.48) + skyDrift);

        // Ultra-silky dispersion-free vertical glass shimmer only at the midpoint of the tilt
        float midTilt = sin(ease * 3.14159265);
        float fluteAmt = midTilt * 0.0032;

        vec3 colDoor = sampleFlutedGlass(uTexA, uvDoor, fluteAmt, 0.0, 22.0, uScroll * 2.4);
        vec3 colRoof = sampleFlutedGlass(uTexB, uvRoof, fluteAmt * 0.6, 0.0, 22.0, uScroll * 2.4);

        float sweep = smoothstep(0.08, 0.92, ease + (vUv.y - 0.5) * 0.36 * midTilt);
        col = mix(colDoor, colRoof, sweep);
    } else {
        // MODE 3: Silky focal-point camera zooms across Hero -> Pickup -> Parcel -> Doorstep
        float t = clamp(uTransition, 0.0, 1.0);
        float ease = t * t * (3.0 - 2.0 * t);

        vec2 uvA = mapCoverUV(vUv, uFocusA, uPortraitFocusA, uZoomA, parA);
        vec2 uvB = mapCoverUV(vUv, uFocusB, uPortraitFocusB, uZoomB, parB);

        // Whisper-delicate dispersion-free glass shimmer across focus pull (zero rainbow artifacts)
        float pulse = sin(ease * 3.14159265);
        float fluteAmt = pulse * 0.0035;

        vec3 colA = sampleFlutedGlass(uTexA, uvA, fluteAmt, 0.0, 24.0, uScroll * 4.0);
        vec3 colB = sampleFlutedGlass(uTexB, uvB, fluteAmt * 0.6, 0.0, 24.0, uScroll * 4.0);

        col = mix(colA, colB, ease);
    }

    // Adaptive warm alabaster (#F6F4EF) atmospheric veil strictly behind the reading zone
    if (uLeftVeil > 0.001) {
        float maskDesktop = 1.0 - smoothstep(0.28, 0.56, vUv.x);
        float maskMobile = 1.0 - smoothstep(0.36, 0.56, vUv.y);
        float mask = mix(maskDesktop, maskMobile, uPortrait);
        vec3 alabaster = vec3(0.9647, 0.9569, 0.9373);
        col = mix(col, alabaster, mask * uLeftVeil);
    }

    gl_FragColor = vec4(col, 1.0);
}
`;

function clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = clamp01((x - edge0) / Math.max(edge1 - edge0, 1e-5));
    return t * t * (3 - 2 * t);
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('WebGL shader creation failed');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(shader) || 'Unknown GLSL compile error';
        gl.deleteShader(shader);
        throw new Error(info);
    }
    return shader;
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = gl.createProgram();
    if (!prog) throw new Error('WebGL program creation failed');
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(prog) || 'Unknown GLSL link error';
        gl.deleteProgram(prog);
        throw new Error(info);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
}

function createTextureFromImage(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture {
    const tex = gl.createTexture();
    if (!tex) throw new Error('WebGL texture creation failed');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    return tex;
}

export default function SellerCinemaStage({
    scrollProgressRef,
    phaseRef,
    onLoadProgress,
    onReady,
    onPhaseChange,
    onWebGLFallback,
    instantSkip,
}: SellerCinemaStageProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const gl = canvas.getContext('webgl', {
            antialias: true,
            alpha: false,
            depth: false,
            stencil: false,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
        });

        if (!gl) {
            onWebGLFallback();
            return;
        }

        let program: WebGLProgram;
        try {
            program = createProgram(gl);
        } catch {
            onWebGLFallback();
            return;
        }

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const posBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
        gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW
        );
        const aPos = gl.getAttribLocation(program, 'aPos');
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
        gl.useProgram(program);

        const uLoc = {
            texA: gl.getUniformLocation(program, 'uTexA'),
            texB: gl.getUniformLocation(program, 'uTexB'),
            truckCutout: gl.getUniformLocation(program, 'uTruckCutout'),
            res: gl.getUniformLocation(program, 'uRes'),
            time: gl.getUniformLocation(program, 'uTime'),
            mode: gl.getUniformLocation(program, 'uMode'),
            transition: gl.getUniformLocation(program, 'uTransition'),
            scroll: gl.getUniformLocation(program, 'uScroll'),
            pointer: gl.getUniformLocation(program, 'uPointer'),
            portrait: gl.getUniformLocation(program, 'uPortrait'),
            focusA: gl.getUniformLocation(program, 'uFocusA'),
            focusB: gl.getUniformLocation(program, 'uFocusB'),
            portraitFocusA: gl.getUniformLocation(program, 'uPortraitFocusA'),
            portraitFocusB: gl.getUniformLocation(program, 'uPortraitFocusB'),
            zoomA: gl.getUniformLocation(program, 'uZoomA'),
            zoomB: gl.getUniformLocation(program, 'uZoomB'),
            leftVeil: gl.getUniformLocation(program, 'uLeftVeil'),
            skyAlive: gl.getUniformLocation(program, 'uSkyAlive'),
        };

        gl.uniform1i(uLoc.texA, 0);
        gl.uniform1i(uLoc.texB, 1);
        gl.uniform1i(uLoc.truckCutout, 2);

        const resize = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const w = Math.max(1, Math.round(window.innerWidth * dpr));
            const h = Math.max(1, Math.round(window.innerHeight * dpr));
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            gl.viewport(0, 0, canvas.width, canvas.height);
        };
        resize();
        window.addEventListener('resize', resize);

        const pointer = { tx: 0, ty: 0, x: 0, y: 0 };
        const onPointerMove = (e: PointerEvent) => {
            pointer.tx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
            pointer.ty = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
        };
        window.addEventListener('pointermove', onPointerMove, { passive: true });

        let disposed = false;
        let ready = false;
        const textures: Partial<Record<PlateKey, WebGLTexture>> = {};

        let smoothScroll = scrollProgressRef.current;
        let introClock = 0;
        let forcedIntro: { phase: IntroPhase; t: number } | null = null;
        let lastPhase: IntroPhase = instantSkip ? 'settled' : 'loading';

        const emitPhase = (next: IntroPhase) => {
            if (lastPhase !== next) {
                lastPhase = next;
                phaseRef.current = next;
                onPhaseChange(next);
            }
        };

        const entries = Object.entries(PLATE_URLS) as [PlateKey, string][];
        let loadedCount = 0;

        Promise.all(
            entries.map(
                ([key, url]) =>
                    new Promise<void>((resolve, reject) => {
                        const img = new Image();
                        img.decoding = 'async';
                        img.onload = () => {
                            if (disposed) {
                                resolve();
                                return;
                            }
                            textures[key] = createTextureFromImage(gl, img);
                            loadedCount += 1;
                            onLoadProgress(Math.min(0.98, 0.1 + (loadedCount / entries.length) * 0.88));
                            resolve();
                        };
                        img.onerror = () => reject(new Error(`Failed to load ${url}`));
                        img.src = url;
                    })
            )
        )
            .then(() => {
                if (disposed) return;
                ready = true;
                onLoadProgress(1);
                onReady();
                if (instantSkip || reducedMotion || phaseRef.current === 'settled') {
                    emitPhase('settled');
                } else {
                    introClock = 0;
                    emitPhase('morph');
                }
            })
            .catch(() => {
                if (!disposed) onWebGLFallback();
            });

        window.__sellerStageDebug = {
            setScroll: (p: number) => {
                const c = clamp01(p);
                scrollProgressRef.current = c;
                smoothScroll = c;
                forcedIntro = null;
                emitPhase('settled');
            },
            setIntroFrame: (targetPhase: IntroPhase, progress01: number) => {
                forcedIntro = { phase: targetPhase, t: clamp01(progress01) };
                emitPhase(targetPhase);
            },
            getState: () => ({
                ready,
                phase: phaseRef.current,
                scroll: smoothScroll,
                drawCalls: 1,
                engine: 'webgl-fluted-cinema',
            }),
        };

        const bindSlot = (unit: number, tex: WebGLTexture | undefined) => {
            if (!tex) return;
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, tex);
        };

        let rafId = 0;
        let lastNow = performance.now();

        const renderFrame = (now: number) => {
            if (disposed) return;
            rafId = requestAnimationFrame(renderFrame);

            const dt = Math.min((now - lastNow) / 1000, 0.05);
            lastNow = now;
            const elapsedSec = now * 0.001;

            const width = window.innerWidth;
            const isPortrait = width < 1024 ? 1.0 : 0.0;

            pointer.x += (pointer.tx - pointer.x) * 0.075;
            pointer.y += (pointer.ty - pointer.y) * 0.075;
            const targetS = clamp01(scrollProgressRef.current);
            smoothScroll = reducedMotion ? targetS : smoothScroll + (targetS - smoothScroll) * 0.11;

            gl.uniform2f(uLoc.res, canvas.width, canvas.height);
            gl.uniform1f(uLoc.time, reducedMotion ? 0 : elapsedSec);
            gl.uniform1f(uLoc.scroll, smoothScroll);
            gl.uniform2f(uLoc.pointer, reducedMotion ? 0 : pointer.x, reducedMotion ? 0 : pointer.y);
            gl.uniform1f(uLoc.portrait, isPortrait);
            gl.uniform1f(uLoc.skyAlive, 0.0);

            if (!ready) {
                gl.uniform1f(uLoc.mode, 0.0);
                gl.uniform1f(uLoc.leftVeil, 0.0);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
                return;
            }

            if (phaseRef.current === 'settled' && !forcedIntro) {
                lastPhase = 'settled';
            }

            let activePhase = phaseRef.current;
            let morphT = 1;
            let wipeT = 1;

            if (forcedIntro) {
                activePhase = forcedIntro.phase;
                morphT = activePhase === 'morph' ? forcedIntro.t : 1;
                wipeT = activePhase === 'wipe' ? forcedIntro.t : activePhase === 'settled' ? 1 : 0;
            } else if (activePhase === 'morph' || activePhase === 'wipe') {
                introClock += dt;
                if (introClock < 1.15) {
                    activePhase = 'morph';
                    emitPhase('morph');
                    morphT = clamp01(introClock / 1.15);
                } else if (introClock < 2.65) {
                    activePhase = 'wipe';
                    emitPhase('wipe');
                    wipeT = clamp01((introClock - 1.15) / 1.50);
                } else {
                    activePhase = 'settled';
                    emitPhase('settled');
                }
            }

            if (activePhase === 'loading') {
                gl.uniform1f(uLoc.mode, 0.0);
                gl.uniform1f(uLoc.leftVeil, 0.0);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
                return;
            }

            if (activePhase === 'morph') {
                bindSlot(0, textures.truckStudio);
                bindSlot(1, textures.hero);
                bindSlot(2, textures.truckCutout);
                gl.uniform1f(uLoc.mode, 1.0);
                gl.uniform1f(uLoc.transition, morphT);
                gl.uniform1f(uLoc.leftVeil, 0.0);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
                return;
            }

            if (activePhase === 'wipe') {
                bindSlot(0, textures.truckStudio);
                bindSlot(1, textures.hero);
                bindSlot(2, textures.truckCutout);
                gl.uniform1f(uLoc.mode, 2.0);
                gl.uniform1f(uLoc.transition, wipeT);
                gl.uniform2f(uLoc.focusB, 0.64, 0.56);
                gl.uniform2f(uLoc.portraitFocusB, 0.64, 0.64);
                gl.uniform1f(uLoc.leftVeil, 0.0);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
                return;
            }

            const s = smoothScroll;
            bindSlot(2, textures.truckCutout);

            if (s < 0.25) {
                const t = smoothstep(0.05, 0.23, s);
                bindSlot(0, textures.hero);
                bindSlot(1, textures.pickup);
                gl.uniform1f(uLoc.mode, 3.0);
                gl.uniform1f(uLoc.transition, t);
                gl.uniform2f(uLoc.focusA, 0.64, 0.64);
                gl.uniform2f(uLoc.focusB, 0.68, 0.50);
                // Portrait: lift bird's-eye truck cleanly into upper half & keep smiling courier + thumbs-up centered!
                gl.uniform2f(uLoc.portraitFocusA, 0.65, 0.72);
                gl.uniform2f(uLoc.portraitFocusB, 0.73, 0.50);
                gl.uniform1f(uLoc.zoomA, 1.0 + t * 0.52);
                gl.uniform1f(uLoc.zoomB, 1.12 - t * 0.12);
                gl.uniform1f(uLoc.leftVeil, isPortrait > 0.5 ? 0.96 : 0.20 + t * 0.26);
            } else if (s < 0.50) {
                const t = smoothstep(0.30, 0.48, s);
                bindSlot(0, textures.pickup);
                bindSlot(1, textures.parcel);
                gl.uniform1f(uLoc.mode, 3.0);
                gl.uniform1f(uLoc.transition, t);
                gl.uniform2f(uLoc.focusA, 0.59, 0.66);
                gl.uniform2f(uLoc.focusB, 0.72, 0.58);
                gl.uniform2f(uLoc.portraitFocusA, 0.73, 0.50);
                gl.uniform2f(uLoc.portraitFocusB, 0.75, 0.72);
                gl.uniform1f(uLoc.zoomA, 1.0 + t * 0.54);
                gl.uniform1f(uLoc.zoomB, 1.12 - t * 0.12);
                gl.uniform1f(uLoc.leftVeil, isPortrait > 0.5 ? 0.96 : 0.46 + t * 0.24);
            } else if (s < 0.75) {
                const t = smoothstep(0.55, 0.73, s);
                bindSlot(0, textures.parcel);
                bindSlot(1, textures.doorstep);
                gl.uniform1f(uLoc.mode, 3.0);
                gl.uniform1f(uLoc.transition, t);
                gl.uniform2f(uLoc.focusA, 0.72, 0.58);
                gl.uniform2f(uLoc.focusB, 0.69, 0.58);
                gl.uniform2f(uLoc.portraitFocusA, 0.75, 0.72);
                gl.uniform2f(uLoc.portraitFocusB, 0.72, 0.72);
                gl.uniform1f(uLoc.zoomA, 1.0 + t * 0.16);
                gl.uniform1f(uLoc.zoomB, 1.07 - t * 0.07);
                gl.uniform1f(uLoc.leftVeil, isPortrait > 0.5 ? 0.96 : 0.70 + t * 0.18);
            } else {
                const t = smoothstep(0.77, 0.97, s);
                bindSlot(0, textures.doorstep);
                bindSlot(1, textures.roof);
                gl.uniform1f(uLoc.mode, 4.0);
                gl.uniform1f(uLoc.transition, t);
                gl.uniform2f(uLoc.focusA, 0.69, 0.58);
                gl.uniform2f(uLoc.focusB, 0.50, 0.50);
                gl.uniform2f(uLoc.portraitFocusA, 0.72, 0.72);
                gl.uniform2f(uLoc.portraitFocusB, 0.50, 0.52);
                gl.uniform1f(uLoc.zoomA, 1.0);
                gl.uniform1f(uLoc.zoomB, 1.0);
                gl.uniform1f(uLoc.leftVeil, (isPortrait > 0.5 ? 0.96 : 0.88) * (1.0 - smoothstep(0.0, 0.55, t)));
                gl.uniform1f(uLoc.skyAlive, smoothstep(0.5, 1.0, t));
            }

            gl.drawArrays(gl.TRIANGLES, 0, 6);
        };

        rafId = requestAnimationFrame(renderFrame);

        return () => {
            disposed = true;
            cancelAnimationFrame(rafId);
            delete window.__sellerStageDebug;
            window.removeEventListener('resize', resize);
            window.removeEventListener('pointermove', onPointerMove);
            Object.values(textures).forEach((tex) => {
                if (tex) gl.deleteTexture(tex);
            });
            gl.deleteBuffer(posBuffer);
            gl.deleteProgram(program);
        };
    }, [instantSkip, onLoadProgress, onPhaseChange, onReady, onWebGLFallback, phaseRef, scrollProgressRef]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="fixed inset-0 z-0 h-full w-full pointer-events-none block"
        />
    );
}
