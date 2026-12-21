import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { IntroWipeHandle } from './IntroTruckTransition';

export type IntroPhase = 'loading' | 'morph' | 'wipe' | 'settled';

interface SellerStorySceneProps {
    /** Ref holding latest normalized scroll progress (0..1) so RAF reads it with zero React re-renders */
    scrollProgressRef: React.MutableRefObject<number>;
    /** Ref to imperative IntroTruckTransition handle for frame-locked wipe updates */
    wipeRef: React.RefObject<IntroWipeHandle | null>;
    /** Triggered when intro phase advances or load progress updates */
    onPhaseChange: (phase: IntroPhase) => void;
    onLoadProgress: (progress: number) => void;
    onWebGLFallback?: () => void;
    /** Skip button flips this true so the intro jumps immediately to settled hero */
    skipIntroRef: React.MutableRefObject<boolean>;
}

const MODEL_BASE = '/models/seller-landing';

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInOutCubic(t: number): number {
    const x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vWorldDir;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vWorldDir;
uniform vec3 uTopColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;

void main() {
    float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
    float skyT = smoothstep(0.42, 0.88, h);
    float midT = smoothstep(0.45, 0.68, h);
    vec3 col = mix(uHorizonColor, uMidColor, midT);
    col = mix(col, uTopColor, skyT);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
}
`;

// Exact anchor constants matching public/models/seller-landing/scene_manifest.json
const HERO_TRUCK_POS = new THREE.Vector3(2.6, 0.08, -0.6408);
const HERO_TRUCK_YAW = 0.2096;
const COURIER_LOCAL = new THREE.Vector3(-1.42, 0.86, 0.16);
const PARCEL_IN_TRUCK_LOCAL = new THREE.Vector3(-1.52, 0.86, -0.44);
const PORCH_PARCEL_POS = new THREE.Vector3(27.58, 0.36, -0.68);
const HOUSE_CENTER = new THREE.Vector3(28.0, 0.0, -4.4);
const HOUSE_DOOR = new THREE.Vector3(28.0, 1.48, -1.54);
const HOUSE_WINDOW = new THREE.Vector3(28.0, 4.48, -1.54);
const HOUSE_ROOF_PEAK = new THREE.Vector3(28.0, 8.43, -4.4);

// Sky color states (Beat 0 pure white -> sunlit morning -> warm porcelain -> DAKDO crisp azure sky!)
const COL_WHITE = new THREE.Color('#FFFFFF');
const COL_HERO_TOP = new THREE.Color('#78B0DC');
const COL_HERO_MID = new THREE.Color('#C4DFF2');
const COL_HERO_HORIZON = new THREE.Color('#F4F6F9');

const COL_DOOR_TOP = new THREE.Color('#7BAFD9');
const COL_DOOR_MID = new THREE.Color('#CFE4F4');
const COL_DOOR_HORIZON = new THREE.Color('#F8F4EE');

const COL_FOOTER_TOP = new THREE.Color('#4D86BC');
const COL_FOOTER_MID = new THREE.Color('#70A8D6');
const COL_FOOTER_HORIZON = new THREE.Color('#B2D5EE');

export default function SellerStoryScene({
    scrollProgressRef,
    wipeRef,
    onPhaseChange,
    onLoadProgress,
    onWebGLFallback,
    skipIntroRef,
}: SellerStorySceneProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance',
            });
        } catch {
            onWebGLFallback?.();
            return;
        }

        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const urlParams = new URLSearchParams(window.location.search);
        const instantSkip = prefersReducedMotion || urlParams.get('skipIntro') === '1';

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.96;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog('#ECF2F8', 38, 120);

        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        scene.environmentIntensity = 0.4;
        pmrem.dispose();

        const camera = new THREE.PerspectiveCamera(
            38,
            container.clientWidth / Math.max(container.clientHeight, 1),
            0.1,
            240
        );

        // Dynamic Gradient Sky Dome
        const skyGeo = new THREE.SphereGeometry(140, 24, 16);
        const skyMat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: SKY_VERTEX,
            fragmentShader: SKY_FRAGMENT,
            uniforms: {
                uTopColor: { value: COL_HERO_TOP.clone() },
                uMidColor: { value: COL_HERO_MID.clone() },
                uHorizonColor: { value: COL_HERO_HORIZON.clone() },
            },
        });
        const skyMesh = new THREE.Mesh(skyGeo, skyMat);
        scene.add(skyMesh);

        // Warm Sunlit Studio Lighting Rig
        const hemiLight = new THREE.HemisphereLight('#CBE5FF', '#ECE4D8', 0.65);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight('#FFF6E8', 2.05);
        sunLight.position.set(16, 24, 22);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(2048, 2048);
        sunLight.shadow.camera.near = 2;
        sunLight.shadow.camera.far = 95;
        sunLight.shadow.camera.left = -28;
        sunLight.shadow.camera.right = 46;
        sunLight.shadow.camera.top = 26;
        sunLight.shadow.camera.bottom = -20;
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.normalBias = 0.03;
        scene.add(sunLight);

        // Subtle cool rim fill from back-left for crisp architectural separation
        const fillLight = new THREE.DirectionalLight('#D8ECFF', 0.55);
        fillLight.position.set(-18, 12, -10);
        scene.add(fillLight);

        // Dedicated warm cargo bay interior light (ramps up when doors open!)
        const bayLight = new THREE.PointLight('#FFE8C6', 0.0, 6.2, 1.4);

        // Dedicated soft studio white ground plane for Beat 1-2 truck intro pass
        const introFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(80, 30),
            new THREE.ShadowMaterial({ opacity: 0.14 })
        );
        introFloor.rotation.x = -Math.PI / 2;
        introFloor.position.set(0, 0.0, 0);
        introFloor.receiveShadow = true;
        scene.add(introFloor);

        // Scene object containers
        const worldGroup = new THREE.Group();
        const truckRig = new THREE.Group();
        const parcelShowcase = new THREE.Group();
        scene.add(worldGroup);
        scene.add(truckRig);
        scene.add(parcelShowcase);

        let rearDoorPosY: THREE.Object3D | null = null;
        let rearDoorNegY: THREE.Object3D | null = null;
        let wheels: THREE.Object3D[] = [];
        let courierRightArm: THREE.Object3D | null = null;
        let courierRightArmBaseRot = new THREE.Euler();
        let clouds: Array<{ obj: THREE.Object3D; baseX: number; speed: number; phase: number }> = [];
        let heroParcelLoaded = false;

        // Reusable scratch vectors (zero per-frame GC!)
        const tmpCamPos = new THREE.Vector3();
        const tmpLookAt = new THREE.Vector3();
        const tmpVecA = new THREE.Vector3();
        const tmpVecB = new THREE.Vector3();
        const tmpQuatA = new THREE.Quaternion();
        const tmpQuatB = new THREE.Quaternion();
        const tmpSkyTop = new THREE.Color();
        const tmpSkyMid = new THREE.Color();
        const tmpSkyHor = new THREE.Color();
        const currentCamPos = new THREE.Vector3(0.0, 1.9, 10.5);
        const currentLookAt = new THREE.Vector3(0.0, 1.5, 0.0);

        const mouseTarget = { x: 0, y: 0 };
        const mouseCurrent = { x: 0, y: 0 };
        const onPointerMove = (e: PointerEvent) => {
            mouseTarget.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2.0;
            mouseTarget.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2.0;
        };
        window.addEventListener('pointermove', onPointerMove, { passive: true });

        const onResize = () => {
            if (!container) return;
            const w = container.clientWidth;
            const h = Math.max(container.clientHeight, 1);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        };
        window.addEventListener('resize', onResize);

        // Configure shadows and tame lightbox envMap reflections on glass cleanly
        const enableShadows = (root: THREE.Object3D, cast = true, receive = true) => {
            root.traverse((node) => {
                if ((node as THREE.Mesh).isMesh) {
                    const m = node as THREE.Mesh;
                    const isCloud = m.name.startsWith('Cloud_') || (m.parent?.name.startsWith('Cloud_') ?? false);
                    const isRoad = m.name === 'HeroRoad' || m.name === 'GroundSlab';
                    m.castShadow = cast && !isCloud && !isRoad;
                    m.receiveShadow = receive && !isCloud;

                    const mats = Array.isArray(m.material) ? m.material : [m.material];
                    for (const mat of mats) {
                        if (mat && (mat.name === 'ArchWindowGlass' || mat.name === 'TruckCabGlass')) {
                            (mat as THREE.MeshStandardMaterial).envMapIntensity = 0.22;
                            mat.needsUpdate = true;
                        }
                    }
                }
            });
        };

        // Load all 4 GLBs cleanly with aggregated progress
        const loader = new GLTFLoader();
        const progressMap = { truck: 0, courier: 0, parcel: 0, world: 0 };
        const updateTotalProgress = () => {
            const total =
                progressMap.truck * 0.3 +
                progressMap.courier * 0.2 +
                progressMap.parcel * 0.15 +
                progressMap.world * 0.35;
            onLoadProgress(total);
        };

        let allReady = false;
        let readyTime = 0;
        let currentPhase: IntroPhase = instantSkip ? 'settled' : 'loading';
        onPhaseChange(currentPhase);

        const setPhase = (next: IntroPhase) => {
            if (currentPhase !== next) {
                currentPhase = next;
                onPhaseChange(next);
            }
        };

        Promise.all([
            loader.loadAsync(`${MODEL_BASE}/bagoo-truck.glb`).then((gltf) => {
                progressMap.truck = 1;
                updateTotalProgress();
                const obj = gltf.scene;
                enableShadows(obj, true, true);
                truckRig.add(obj);
                rearDoorPosY = obj.getObjectByName('RearDoorPosY') ?? null;
                rearDoorNegY = obj.getObjectByName('RearDoorNegY') ?? null;
                wheels = ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR']
                    .map((n) => obj.getObjectByName(n))
                    .filter((w): w is THREE.Object3D => Boolean(w));
                bayLight.position.set(-1.62, 2.38, 0.08);
                truckRig.add(bayLight);
            }),
            loader.loadAsync(`${MODEL_BASE}/bagoo-courier.glb`).then((gltf) => {
                progressMap.courier = 1;
                updateTotalProgress();
                const obj = gltf.scene;
                enableShadows(obj, true, true);
                obj.position.copy(COURIER_LOCAL);
                truckRig.add(obj);
                courierRightArm = obj.getObjectByName('CourierRightArm') ?? null;
                if (courierRightArm) {
                    courierRightArmBaseRot.copy(courierRightArm.rotation);
                }
            }),
            loader.loadAsync(`${MODEL_BASE}/bagoo-parcel.glb`).then((gltf) => {
                progressMap.parcel = 1;
                updateTotalProgress();
                const obj = gltf.scene;
                enableShadows(obj, true, true);
                parcelShowcase.add(obj);
                heroParcelLoaded = true;
            }),
            loader.loadAsync(`${MODEL_BASE}/neighborhood-world.glb`).then((gltf) => {
                progressMap.world = 1;
                updateTotalProgress();
                const obj = gltf.scene;
                enableShadows(obj, true, true);
                worldGroup.add(obj);
                clouds = [];
                obj.traverse((child) => {
                    if (/^Cloud_\d+$/.test(child.name)) {
                        // Part center clouds outward so the center sky stays crisp behind footer typography
                        if (child.name === 'Cloud_2') {
                            child.position.x += 8.5;
                        } else if (child.name === 'Cloud_5') {
                            child.position.x -= 9.5;
                        }
                        clouds.push({
                            obj: child,
                            baseX: child.position.x,
                            speed: 0.22 + clouds.length * 0.045,
                            phase: clouds.length * 1.17,
                        });
                    }
                });
            }),
        ])
            .then(() => {
                allReady = true;
                readyTime = performance.now();
                onLoadProgress(1);
                if (instantSkip) {
                    setPhase('settled');
                    wipeRef.current?.setWipe(112, 118, false);
                    wipeRef.current?.setBackdropOpacity(0);
                }
            })
            .catch(() => {
                onWebGLFallback?.();
            });

        // Compute world position/quat of hero parcel while tucked inside truck cargo bay
        const getParcelInTruckPose = (outPos: THREE.Vector3, outQuat: THREE.Quaternion) => {
            truckRig.updateMatrixWorld(true);
            outPos.copy(PARCEL_IN_TRUCK_LOCAL).applyMatrix4(truckRig.matrixWorld);
            outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), truckRig.rotation.y + 0.24);
        };

        let disposed = false;
        let rafId = 0;
        let smoothedScroll = scrollProgressRef.current;
        let lastTime = performance.now();
        let wheelSpin = 0;

        // Intro camera studio white position (centered squarely on SideLogoRight panel!)
        const introWhiteCamPos = new THREE.Vector3(-0.45, 1.88, 3.6);
        const introPullbackCamPos = new THREE.Vector3(-0.15, 1.92, 9.8);
        const introLookAt = new THREE.Vector3(-0.45, 1.85, 0.0);

        const animate = (now: number) => {
            if (disposed) return;
            const dt = Math.min(0.05, (now - lastTime) * 0.001);
            lastTime = now;
            const elapsedSec = now * 0.001;
            const isMobile = container.clientWidth < 1024;

            // Damped pointer parallax
            mouseCurrent.x += (mouseTarget.x - mouseCurrent.x) * 0.06;
            mouseCurrent.y += (mouseTarget.y - mouseCurrent.y) * 0.06;

            // Drift 3D clouds gently above the neighborhood & footer sky
            for (let i = 0; i < clouds.length; i++) {
                const c = clouds[i];
                const drift = Math.sin(elapsedSec * 0.14 * c.speed + c.phase) * 2.8;
                c.obj.position.x = c.baseX + drift;
            }

            // Friendly subtle breathing & thumbs-up wave on the Bagoo courier!
            if (courierRightArm) {
                const bob = prefersReducedMotion ? 0 : Math.sin(elapsedSec * 2.4) * 0.055;
                courierRightArm.rotation.z = courierRightArmBaseRot.z + bob;
                courierRightArm.rotation.x = courierRightArmBaseRot.x + bob * 0.3;
            }

            // Allow instant skip click at any moment during intro
            if (skipIntroRef.current && currentPhase !== 'settled' && allReady) {
                setPhase('settled');
                wipeRef.current?.setWipe(112, 118, false);
                wipeRef.current?.setBackdropOpacity(0);
            }

            // ---------------------------------------------------------------
            // INTRO SEQUENCE (Beats 0 -> 1 -> 2 -> settled)
            // ---------------------------------------------------------------
            if (currentPhase !== 'settled') {
                worldGroup.visible = currentPhase === 'wipe';
                parcelShowcase.visible = false;
                introFloor.visible = true;

                // Keep pure white backdrop while preloading/morphing
                skyMat.uniforms.uTopColor.value.copy(currentPhase === 'wipe' ? COL_HERO_TOP : COL_WHITE);
                skyMat.uniforms.uMidColor.value.copy(currentPhase === 'wipe' ? COL_HERO_MID : COL_WHITE);
                skyMat.uniforms.uHorizonColor.value.copy(currentPhase === 'wipe' ? COL_HERO_HORIZON : COL_WHITE);
                if (scene.fog instanceof THREE.Fog) {
                    scene.fog.color.copy(currentPhase === 'wipe' ? COL_HERO_HORIZON : COL_WHITE);
                }

                if (!allReady) {
                    truckRig.position.set(0, 0, 0);
                    truckRig.rotation.set(0, 0, 0);
                    camera.position.copy(introWhiteCamPos);
                    camera.lookAt(introLookAt);
                    renderer.render(scene, camera);
                    rafId = requestAnimationFrame(animate);
                    return;
                }

                const sinceReady = (now - readyTime) * 0.001;
                // Timeline:
                // 0.00 - 0.55s: brief crisp logo hold (Beat 0)
                // 0.55 - 1.45s: logo morphs onto truck side as camera dollies back (Beat 1)
                // 1.45 - 2.95s: truck accelerates across screen right, white curtain + fluted glass wipe follows bumper (Beat 2)
                if (sinceReady < 0.55) {
                    setPhase('loading');
                    truckRig.position.set(0, 0, 0);
                    truckRig.rotation.set(0, 0, 0);
                    camera.position.copy(introWhiteCamPos);
                    camera.lookAt(introLookAt);
                    wipeRef.current?.setLogoOpacity(1, 1);
                    wipeRef.current?.setBackdropOpacity(1);
                    wipeRef.current?.setWipe(0, 0, false);
                } else if (sinceReady < 1.45) {
                    setPhase('morph');
                    worldGroup.visible = false;
                    const mt = easeInOutCubic((sinceReady - 0.55) / 0.9);
                    truckRig.position.set(0, 0, 0);
                    truckRig.rotation.set(0, 0, 0);
                    camera.position.lerpVectors(introWhiteCamPos, introPullbackCamPos, mt);
                    camera.position.z = isMobile ? THREE.MathUtils.lerp(4.4, 12.2, mt) : camera.position.z;
                    camera.lookAt(introLookAt.x, introLookAt.y, 0);
                    // Fade the 2D white overlay curtain gently away to reveal full 3D truck on studio white!
                    wipeRef.current?.setLogoOpacity(Math.max(0, 1 - mt * 2.2), 1 + mt * 0.08);
                    wipeRef.current?.setBackdropOpacity(Math.max(0, 1 - mt * 1.4));
                    wipeRef.current?.setWipe(0, 0, false);
                } else if (sinceReady < 3.05) {
                    setPhase('wipe');
                    worldGroup.visible = true;
                    const wt = (sinceReady - 1.45) / 1.6;
                    const driveEased = easeInOutCubic(wt);
                    const truckX = THREE.MathUtils.lerp(-1.2, 13.5, driveEased);
                    truckRig.position.set(truckX, 0, 0);
                    // Subtle dynamic acceleration tilt
                    truckRig.rotation.set(0, 0, -Math.sin(wt * Math.PI) * 0.028);

                    wheelSpin -= dt * (4.0 + Math.sin(wt * Math.PI) * 14.0);
                    for (let i = 0; i < wheels.length; i++) {
                        wheels[i].rotation.z = wheelSpin;
                    }

                    // Keep intro camera steady during wipe, subtly tracking toward Hero sky composition
                    camera.position.set(
                        THREE.MathUtils.lerp(-0.15, isMobile ? 0.5 : -2.6, driveEased * 0.55),
                        THREE.MathUtils.lerp(1.92, isMobile ? 3.5 : 3.2, driveEased * 0.55),
                        isMobile ? 12.2 : 11.2
                    );
                    camera.lookAt(
                        THREE.MathUtils.lerp(-0.45, 0.8, driveEased * 0.55),
                        THREE.MathUtils.lerp(1.85, 1.5, driveEased * 0.55),
                        0
                    );

                    // Project front bumper (white curtain edge ahead of truck) and rear bumper (fluted glass behind truck)
                    tmpVecA.set(2.95, 1.4, 0.0).applyMatrix4(truckRig.matrixWorld);
                    tmpVecA.project(camera);
                    const rawFrontPct = (tmpVecA.x * 0.5 + 0.5) * 100.0;
                    const frontPct = Math.max(0, Math.min(115, THREE.MathUtils.lerp(rawFrontPct, Math.max(rawFrontPct, 115 * wt), wt)));

                    tmpVecB.set(-2.35, 1.4, 0.0).applyMatrix4(truckRig.matrixWorld);
                    tmpVecB.project(camera);
                    const rawRearPct = (tmpVecB.x * 0.5 + 0.5) * 100.0;
                    const rearPct = Math.max(0, Math.min(118, THREE.MathUtils.lerp(rawRearPct, Math.max(rawRearPct, 118 * wt), wt)));

                    wipeRef.current?.setLogoOpacity(0, 1);
                    wipeRef.current?.setBackdropOpacity(1);
                    wipeRef.current?.setWipe(frontPct, rearPct, wt > 0.04 && wt < 0.98);
                } else {
                    setPhase('settled');
                    wipeRef.current?.setWipe(115, 118, false);
                    wipeRef.current?.setBackdropOpacity(0);
                    // Snap camera smoothly toward Hero starting frame
                    currentCamPos.set(isMobile ? 1.6 : -2.6, isMobile ? 4.2 : 3.7, isMobile ? 13.8 : 11.4);
                    currentLookAt.set(isMobile ? 2.8 : -0.35, isMobile ? 0.85 : 1.75, -1.5);
                }

                renderer.render(scene, camera);
                rafId = requestAnimationFrame(animate);
                return;
            }

            // ---------------------------------------------------------------
            // SETTLED CONTINUOUS 5-CHAPTER SCROLL CHOREOGRAPHY (Beats 3 -> 7)
            // ---------------------------------------------------------------
            worldGroup.visible = true;
            introFloor.visible = false;
            parcelShowcase.visible = heroParcelLoaded;

            // Smooth spring-damped scroll progress (instant converge when ?skipIntro=1 for deterministic screenshots)
            const targetScroll = Math.max(0, Math.min(1, scrollProgressRef.current));
            const snapImmediate = instantSkip || prefersReducedMotion;
            smoothedScroll += (targetScroll - smoothedScroll) * (snapImmediate ? 1.0 : Math.min(1, dt * 7.5));
            const s = smoothedScroll;

            // Subtle truck position on winding road (parks cleanly during open-door courier inspection!)
            const cruiseT = smoothstep(0.0, 0.22, s);
            const driveOutT = smoothstep(0.56, 0.72, s);
            const truckX = HERO_TRUCK_POS.x + cruiseT * 0.45 + driveOutT * 10.5;
            const roadZ = -(1.9 * Math.sin((truckX + 2.0) * 0.14) - 0.5);
            const dyDx = 1.9 * 0.14 * Math.cos((truckX + 2.0) * 0.14);
            const roadYaw = Math.atan2(dyDx, 1.0);
            truckRig.position.set(truckX, HERO_TRUCK_POS.y, roadZ);
            truckRig.rotation.set(0, roadYaw, 0);

            // Spin wheels organically when hero cruises or pulls away
            const wheelDriveRate = cruiseT * 0.65 + driveOutT * 9.0;
            if (!prefersReducedMotion) {
                wheelSpin -= dt * (0.35 * (s < 0.20 ? 1 : 0) + wheelDriveRate);
            }
            for (let i = 0; i < wheels.length; i++) {
                wheels[i].rotation.z = wheelSpin;
            }

            // Articulated Rear Doors swing open cleanly for Beat 4 and close smoothly as parcel glides out
            const openIn = smoothstep(0.14, 0.23, s);
            const closeOut = 1.0 - smoothstep(0.41, 0.48, s);
            const doorOpenT = openIn * closeOut;
            const doorAngle = easeInOutCubic(doorOpenT) * THREE.MathUtils.degToRad(118);
            if (rearDoorPosY) rearDoorPosY.rotation.y = -doorAngle;
            if (rearDoorNegY) rearDoorNegY.rotation.y = doorAngle;
            bayLight.intensity = easeInOutCubic(doorOpenT) * 2.8;

            // Hero Parcel Choreography: inside truck cargo -> floating showcase -> lands flush on porch step!
            if (heroParcelLoaded) {
                const toShowcase = easeInOutCubic(smoothstep(0.35, 0.44, s));
                const toPorch = easeInOutCubic(smoothstep(0.62, 0.72, s));

                getParcelInTruckPose(tmpVecA, tmpQuatA);
                // Showcase pose cleanly poised on RIGHT half (desktop) / upper showcase band (mobile)!
                const showcasePos = isMobile
                    ? new THREE.Vector3(26.8, 1.48, 2.9)
                    : new THREE.Vector3(26.95, 1.38, 2.85);
                const showcaseQuat = tmpQuatB.setFromEuler(
                    new THREE.Euler(0.10, -0.58 + (prefersReducedMotion ? 0 : Math.sin(elapsedSec * 0.9) * 0.14), 0.04)
                );

                if (toPorch < 0.001) {
                    parcelShowcase.position.lerpVectors(tmpVecA, showcasePos, toShowcase);
                    parcelShowcase.position.y += Math.sin(toShowcase * Math.PI) * 0.55;
                    parcelShowcase.quaternion.slerpQuaternions(tmpQuatA, showcaseQuat, toShowcase);
                    parcelShowcase.scale.setScalar(THREE.MathUtils.lerp(1.0, 1.28, toShowcase));
                } else {
                    parcelShowcase.position.lerpVectors(showcasePos, PORCH_PARCEL_POS, toPorch);
                    parcelShowcase.position.y += Math.sin(toPorch * Math.PI) * 0.42;
                    tmpQuatA.setFromEuler(new THREE.Euler(0, 0.28, 0));
                    parcelShowcase.quaternion.slerpQuaternions(showcaseQuat, tmpQuatA, toPorch);
                    parcelShowcase.scale.setScalar(THREE.MathUtils.lerp(1.28, 1.0, toPorch));
                }
            }

            // Compute Camera Anchor Keyframes aligned precisely to section centers (0.00, 0.34, 0.59, 0.84, 1.00)
            // Beat 3 (0.00 -> 0.09): HERO — Sunlit architectural neighborhood + truck on right half
            const heroCam = isMobile
                ? new THREE.Vector3(1.8, 4.3, 15.6)
                : new THREE.Vector3(-2.6, 3.7, 11.4);
            const heroLook = isMobile
                ? new THREE.Vector3(2.6, -0.05, -0.8)
                : new THREE.Vector3(-0.35, 1.75, -1.5);

            // Beat 4 (0.22 -> 0.35): OPEN REAR TRUCK + COURIER THUMBS-UP (truck pushed RIGHT on desktop!)
            const truckLocalCam = isMobile
                ? new THREE.Vector3(-7.6, 2.15, 0.0)
                : new THREE.Vector3(-8.0, 2.04, -0.35);
            const truckLocalLook = isMobile
                ? new THREE.Vector3(-1.35, 0.95, 0.0)
                : new THREE.Vector3(-1.35, 1.56, -1.75);
            truckRig.updateMatrixWorld(true);
            const bayCam = truckLocalCam.clone().applyMatrix4(truckRig.matrixWorld);
            const bayLook = truckLocalLook.clone().applyMatrix4(truckRig.matrixWorld);

            // Beat 5 (0.45 -> 0.62): HERO BRANDED PARCEL SHOWCASE (framed cleanly on RIGHT half / upper mobile band!)
            const parcelCam = isMobile
                ? new THREE.Vector3(25.1, 2.05, 6.9)
                : new THREE.Vector3(24.1, 1.88, 6.25);
            const parcelLook = isMobile
                ? new THREE.Vector3(26.7, 0.90, 2.0)
                : new THREE.Vector3(25.55, 1.34, 1.95);

            // Beat 6 (0.72 -> 0.85): PARCEL RESTING ON SUNLIT DOORSTEP (door & potted plant on right!)
            const porchCam = isMobile
                ? new THREE.Vector3(26.4, 1.9, 5.4)
                : new THREE.Vector3(25.3, 1.95, 5.15);
            const porchLook = isMobile
                ? new THREE.Vector3(27.7, 0.65, -1.0)
                : new THREE.Vector3(26.35, 1.32, -1.1);

            // Beat 7 (0.85 -> 1.00): TILT UP PAST WINDOW -> OVER PITCHED ROOF -> AZURE SKY & CLOUDS!
            const roofCam = isMobile
                ? new THREE.Vector3(27.5, 6.2, 6.8)
                : new THREE.Vector3(27.8, 6.1, 7.0);
            const roofLook = isMobile
                ? new THREE.Vector3(28.0, 12.6, -6.5)
                : new THREE.Vector3(28.0, 12.8, -6.5);

            // Blend seamlessly along the exact 5-beat curve
            if (s < 0.09) {
                tmpCamPos.copy(heroCam);
                tmpLookAt.copy(heroLook);
            } else if (s < 0.22) {
                const t = easeInOutCubic(smoothstep(0.09, 0.22, s));
                tmpCamPos.lerpVectors(heroCam, bayCam, t);
                tmpLookAt.lerpVectors(heroLook, bayLook, t);
            } else if (s < 0.35) {
                const holdDrift = (s - 0.22) / 0.13;
                tmpCamPos.copy(bayCam).addScaledVector(tmpVecB.set(0.28, -0.05, -0.10), holdDrift);
                tmpLookAt.copy(bayLook);
            } else if (s < 0.45) {
                const t = easeInOutCubic(smoothstep(0.35, 0.45, s));
                tmpCamPos.lerpVectors(bayCam, parcelCam, t);
                tmpCamPos.y += Math.sin(t * Math.PI) * 1.1;
                tmpLookAt.lerpVectors(bayLook, parcelLook, t);
            } else if (s < 0.62) {
                tmpCamPos.copy(parcelCam);
                tmpLookAt.copy(parcelLook);
            } else if (s < 0.72) {
                const t = easeInOutCubic(smoothstep(0.62, 0.72, s));
                tmpCamPos.lerpVectors(parcelCam, porchCam, t);
                tmpLookAt.lerpVectors(parcelLook, porchLook, t);
            } else if (s < 0.85) {
                tmpCamPos.copy(porchCam);
                tmpLookAt.copy(porchLook);
            } else {
                const t = easeInOutCubic(smoothstep(0.85, 1.00, s));
                tmpCamPos.lerpVectors(porchCam, roofCam, t);
                if (t < 0.45) {
                    const wt = t / 0.45;
                    tmpLookAt.lerpVectors(porchLook, HOUSE_WINDOW, wt * 0.7);
                } else {
                    const wt = (t - 0.45) / 0.55;
                    const midWin = tmpVecB.copy(porchLook).lerp(HOUSE_WINDOW, 0.7);
                    tmpLookAt.lerpVectors(midWin, roofLook, easeInOutCubic(wt));
                }
                void HOUSE_CENTER;
                void HOUSE_DOOR;
                void HOUSE_ROOF_PEAK;
            }

            // Smooth subtle pointer parallax (disabled on mobile)
            const px = isMobile ? 0 : mouseCurrent.x * 0.28;
            const py = isMobile ? 0 : -mouseCurrent.y * 0.14;
            tmpCamPos.x += px;
            tmpCamPos.y += py;

            currentCamPos.lerp(tmpCamPos, snapImmediate ? 1.0 : Math.min(1, dt * 8.5));
            currentLookAt.lerp(tmpLookAt, snapImmediate ? 1.0 : Math.min(1, dt * 8.5));

            camera.position.copy(currentCamPos);
            camera.lookAt(currentLookAt);

            // Smooth Sky Palette Transitions (morning architectural -> warm porch -> crisp DAKDO azure sky!)
            const toDoorSky = smoothstep(0.50, 0.72, s);
            const toFooterSky = smoothstep(0.78, 0.96, s);

            tmpSkyTop.copy(COL_HERO_TOP).lerp(COL_DOOR_TOP, toDoorSky).lerp(COL_FOOTER_TOP, toFooterSky);
            tmpSkyMid.copy(COL_HERO_MID).lerp(COL_DOOR_MID, toDoorSky).lerp(COL_FOOTER_MID, toFooterSky);
            tmpSkyHor.copy(COL_HERO_HORIZON).lerp(COL_DOOR_HORIZON, toDoorSky).lerp(COL_FOOTER_HORIZON, toFooterSky);

            skyMat.uniforms.uTopColor.value.copy(tmpSkyTop);
            skyMat.uniforms.uMidColor.value.copy(tmpSkyMid);
            skyMat.uniforms.uHorizonColor.value.copy(tmpSkyHor);
            if (scene.fog instanceof THREE.Fog) {
                scene.fog.color.copy(tmpSkyHor);
            }

            renderer.render(scene, camera);
            rafId = requestAnimationFrame(animate);
        };

        rafId = requestAnimationFrame(animate);

        return () => {
            disposed = true;
            cancelAnimationFrame(rafId);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('resize', onResize);
            skyGeo.dispose();
            skyMat.dispose();
            envTex.dispose();
            introFloor.geometry.dispose();
            (introFloor.material as THREE.Material).dispose();
            renderer.dispose();
            if (renderer.domElement.parentNode === container) {
                container.removeChild(renderer.domElement);
            }
        };
    }, [onLoadProgress, onPhaseChange, onWebGLFallback, scrollProgressRef, skipIntroRef, wipeRef]);

    return (
        <div
            ref={containerRef}
            aria-hidden="true"
            className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
            style={{
                background: 'linear-gradient(180deg, #9FC5E4 0%, #DFECF6 54%, #F4F6F9 100%)',
            }}
        />
    );
}
