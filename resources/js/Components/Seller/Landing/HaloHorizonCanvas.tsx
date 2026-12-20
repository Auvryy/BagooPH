import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface HaloHorizonCanvasProps {
    /** 0..1 scroll progress that raises and intensifies the luminous horizon */
    scrollProgress?: number;
    /** Optional className for sizing/positioning */
    className?: string;
    /** Subtle variant for the closing CTA stage */
    variant?: 'hero' | 'closing';
}

const VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uIntro;
uniform float uScroll;
uniform float uVariant;

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);

    // Subtle pointer parallax
    vec2 ptr = (uPointer - 0.5) * vec2(0.14, 0.08);
    float x = (uv.x - 0.5 - ptr.x * 0.45) * min(aspect, 1.85);

    // Horizon curve shape: rises gently on intro and lifts dramatically on scroll
    float introLift = mix(-0.18, 0.0, uIntro);
    float scrollLift = uScroll * 0.56;
    float baseHeight = (uVariant > 0.5 ? 0.08 : 0.075) + introLift + scrollLift;

    // Gentle organic undulation
    float wave = sin(x * 1.4 + uTime * 0.45) * 0.014 + cos(x * 2.3 - uTime * 0.3) * 0.008;
    float archStrength = mix(0.26, 0.48, uScroll) * (uVariant > 0.5 ? 0.85 : 1.0);
    float curveY = baseHeight - (x * x) * archStrength + wave;

    float d = uv.y - curveY;

    // Crisp luminous filament right along the horizon edge
    float coreSharpness = mix(0.0085, 0.013, uIntro);
    float filament = exp(-abs(d) / coreSharpness);

    // Upper atmospheric bloom (radiates upward into obsidian sky)
    float upperMask = smoothstep(-0.04, 0.015, d);
    float upperBloom = exp(-max(d, 0.0) * (3.6 - uScroll * 1.1)) * upperMask;

    // Lower warm halo bounce (creates tactile backlit glass depth)
    float lowerMask = smoothstep(0.03, -0.02, d);
    float lowerGlow = exp(-max(-d, 0.0) * 5.2) * lowerMask;

    // Secondary wide ambient aura
    vec2 haloCenter = vec2(0.5 + ptr.x * 0.35, curveY + 0.04);
    vec2 delta = (uv - haloCenter) * vec2(aspect * 0.62, 1.15);
    float radialAura = exp(-dot(delta, delta) * 3.4);

    // Color palette: Deep Obsidian -> Bagoo Crimson -> Incandescent Coral -> Warm Pearl Core
    vec3 obsidian = vec3(0.027, 0.027, 0.039);
    vec3 crimson  = vec3(0.878, 0.051, 0.259); // #E00D42
    vec3 coral    = vec3(1.000, 0.355, 0.215); // #FF5B37
    vec3 pearl    = vec3(1.000, 0.935, 0.895); // #FFEFE4

    // Organic shimmer modulation along the arc
    float shimmer = 0.88 + 0.12 * noise(vec2(uv.x * 5.5 + uTime * 0.2, uv.y * 3.0 - uTime * 0.15));

    vec3 col = obsidian;
    col += crimson * radialAura * 0.52 * uIntro * shimmer;
    col += mix(crimson, coral, 0.55) * upperBloom * 0.92 * uIntro * shimmer;
    col += crimson * lowerGlow * 0.65 * uIntro;
    col += mix(coral, pearl, 0.72) * filament * (1.25 + uScroll * 0.35) * uIntro;

    // Subtle specular highlight at the apex of the arc
    float apex = exp(-x * x * 5.5) * exp(-abs(d) * 38.0);
    col += pearl * apex * 0.55 * uIntro;

    // Subtle photographic film grain (anti-banding & tactile materiality)
    float grain = (hash(gl_FragCoord.xy + fract(uTime * 17.3)) - 0.5) * 0.028;
    col += grain;

    // Vignette edges softly into deep obsidian
    float vig = smoothstep(1.35, 0.22, length((uv - 0.5) * vec2(1.05, 1.15)));
    col = mix(obsidian, col, 0.45 + 0.55 * vig);

    gl_FragColor = vec4(col, 1.0);
}
`;

export default function HaloHorizonCanvas({
    scrollProgress = 0,
    className = '',
    variant = 'hero',
}: HaloHorizonCanvasProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const scrollRef = useRef(scrollProgress);

    useEffect(() => {
        scrollRef.current = scrollProgress;
    }, [scrollProgress]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let renderer: THREE.WebGLRenderer | null = null;
        let rafId = 0;
        let disposed = false;

        try {
            renderer = new THREE.WebGLRenderer({
                antialias: false,
                alpha: false,
                powerPreference: 'high-performance',
            });
        } catch {
            // WebGL unavailable — CSS fallback gradient behind the canvas remains visible
            return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
        renderer.setPixelRatio(dpr);
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        const uniforms = {
            uTime: { value: 0 },
            uResolution: { value: new THREE.Vector2(container.clientWidth * dpr, container.clientHeight * dpr) },
            uPointer: { value: new THREE.Vector2(0.5, 0.5) },
            uIntro: { value: 0 },
            uScroll: { value: scrollRef.current },
            uVariant: { value: variant === 'closing' ? 1.0 : 0.0 },
        };

        const geometry = new THREE.PlaneGeometry(2, 2);
        const material = new THREE.ShaderMaterial({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms,
            depthWrite: false,
            depthTest: false,
        });

        const mesh = new THREE.Mesh(geometry, material);
        scene.add(mesh);

        const targetPointer = { x: 0.5, y: 0.5 };
        const onPointerMove = (e: PointerEvent) => {
            targetPointer.x = e.clientX / Math.max(window.innerWidth, 1);
            targetPointer.y = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
        };

        const onResize = () => {
            if (!renderer || !container) return;
            const w = container.clientWidth;
            const h = container.clientHeight;
            renderer.setSize(w, h);
            uniforms.uResolution.value.set(w * dpr, h * dpr);
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('resize', onResize);

        const startTime = performance.now();
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const animate = (now: number) => {
            if (disposed || !renderer) return;
            const elapsed = (now - startTime) * 0.001;

            // Smooth cubic-out intro bloom over 1.3s
            const introRaw = prefersReducedMotion ? 1.0 : Math.min(elapsed / 1.3, 1.0);
            const introEased = 1.0 - Math.pow(1.0 - introRaw, 3.0);

            uniforms.uTime.value = prefersReducedMotion ? 0.0 : elapsed;
            uniforms.uIntro.value = introEased;
            uniforms.uScroll.value += (scrollRef.current - uniforms.uScroll.value) * 0.12;
            uniforms.uPointer.value.x += (targetPointer.x - uniforms.uPointer.value.x) * 0.06;
            uniforms.uPointer.value.y += (targetPointer.y - uniforms.uPointer.value.y) * 0.06;

            renderer.render(scene, camera);
            rafId = requestAnimationFrame(animate);
        };

        rafId = requestAnimationFrame(animate);

        return () => {
            disposed = true;
            cancelAnimationFrame(rafId);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('resize', onResize);
            geometry.dispose();
            material.dispose();
            renderer?.dispose();
            if (renderer?.domElement.parentNode === container) {
                container.removeChild(renderer.domElement);
            }
        };
    }, [variant]);

    return (
        <div
            ref={containerRef}
            aria-hidden="true"
            className={`pointer-events-none select-none overflow-hidden ${className}`}
            style={{
                background:
                    'radial-gradient(ellipse 90% 45% at 50% 92%, rgba(224,13,66,0.42) 0%, rgba(255,91,55,0.16) 36%, rgba(7,7,10,1) 74%)',
            }}
        />
    );
}
