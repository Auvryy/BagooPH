import { useEffect, useRef, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Compass, MapPin, Minus, Navigation, Plus, RotateCcw, Route } from 'lucide-react';
import type { Map as LeafletMap } from 'leaflet';
import { CourierPanel, courierButton, courierClasses } from '@/Components/CourierUI';
import { courierMapCoordinates, courierPath, directionsUrl, type CourierMapJob } from '@/utils/courier';
import useCourierRoadRoute from '@/hooks/useCourierRoadRoute';
import type { RoadMode } from '@/utils/courierRoadRoute';

const LAGUNA_CENTER: [number, number] = [14.2084, 121.1574];

export default function CourierJobMap({ job, embedded = false, fallbackCenter }: { job?: CourierMapJob; embedded?: boolean; fallbackCenter?: [number, number] }) {
    const container = useRef<HTMLDivElement>(null);
    const map = useRef<LeafletMap | null>(null);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [attempt, setAttempt] = useState(0);
    const [mapReady, setMapReady] = useState(false);
    const [riderGps, setRiderGps] = useState<[number, number] | null>(null);

    const coordinates = job ? courierMapCoordinates(job.place) : null;
    const latitude = coordinates?.[0];
    const longitude = coordinates?.[1];
    const directions = job ? directionsUrl(job.place) : null;
    const title = job ? (job.stopLabel ?? 'Delivery map') : 'Current rider GPS';
    const road = useCourierRoadRoute(job, coordinates, import.meta.env?.VITE_GEOAPIFY_API_KEY ?? '', false);

    const riderLocation: [number, number] = road.origin || riderGps || fallbackCenter || LAGUNA_CENTER;

    useEffect(() => {
        if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    if (pos.coords.latitude && pos.coords.longitude) {
                        setRiderGps([pos.coords.latitude, pos.coords.longitude]);
                    }
                },
                () => {},
                { enableHighAccuracy: true, timeout: 6000 }
            );
        }
    }, [Boolean(job)]);

    useEffect(() => {
        if (job && (latitude === undefined || longitude === undefined)) return;
        if (!container.current) return;
        let cancelled = false;
        let observer: ResizeObserver | undefined;
        let timeout: ReturnType<typeof setTimeout> | undefined;
        setStatus('loading');
        setMapReady(false);
        void import('leaflet').then(leaflet => {
            if (cancelled || !container.current) return;
            const instance = leaflet.map(container.current, {
                preferCanvas: true, zoomControl: false, scrollWheelZoom: false, keyboard: true,
                zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, inertia: false,
            });
            map.current = instance;
            instance.attributionControl.setPrefix(false);
            const tiles = leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19, keepBuffer: 1,
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
            });
            let failed = false;
            tiles.on('tileerror', () => { failed = true; clearTimeout(timeout); if (!cancelled) setStatus('error'); });
            tiles.on('load', () => { clearTimeout(timeout); if (!cancelled && !failed) setStatus('ready'); });
            timeout = setTimeout(() => { if (!cancelled) setStatus('error'); }, 15000);
            tiles.addTo(instance);

            if (!job) {
                instance.setView(riderLocation, 16, { animate: false });
                leaflet.circleMarker(riderLocation, {
                    radius: 9,
                    color: '#FFFFFF',
                    weight: 3,
                    fillColor: '#18181B',
                    fillOpacity: 1,
                }).addTo(instance).bindTooltip('Current rider GPS');
            } else {
                instance.setView([latitude!, longitude!], 16, { animate: false });
                const label = document.createElement('span');
                label.textContent = job?.place.name || title;
                leaflet.circleMarker([latitude!, longitude!], {
                    radius: 9,
                    color: '#FFFFFF',
                    weight: 3,
                    fillColor: '#E00D42',
                    fillOpacity: 1,
                }).addTo(instance).bindTooltip(label);
            }

            if (typeof ResizeObserver !== 'undefined') {
                observer = new ResizeObserver(() => instance.invalidateSize({ animate: false }));
                observer.observe(container.current);
            }
            setMapReady(true);
        }).catch(() => { if (!cancelled) setStatus('error'); });
        return () => {
            cancelled = true;
            clearTimeout(timeout);
            observer?.disconnect();
            map.current?.remove();
            map.current = null;
        };
    }, [job?.key, job?.status, job?.place.name, title, latitude, longitude, Boolean(job), job ? null : riderLocation[0], job ? null : riderLocation[1], attempt]);

    // Before road navigation starts, show a dashed preview line from the rider (or the stop alone) and fit both once.
    useEffect(() => {
        if (!mapReady || !job || road.lines || !riderGps || latitude === undefined || longitude === undefined || !map.current) return;
        let cancelled = false;
        let layer: import('leaflet').LayerGroup | undefined;
        void import('leaflet').then(L => {
            if (cancelled || !map.current) return;
            layer = L.layerGroup().addTo(map.current);
            L.polyline([riderGps, [latitude, longitude]], { color: '#E00D42', weight: 4, dashArray: '8 8', opacity: 0.85, interactive: false }).addTo(layer);
            L.circleMarker(riderGps, { radius: 8, color: '#FFFFFF', weight: 3, fillColor: '#18181B', fillOpacity: 1 }).addTo(layer).bindTooltip('You are here');
            map.current.fitBounds(L.latLngBounds([riderGps, [latitude, longitude]]), { padding: [48, 64], maxZoom: 16, animate: false });
        });
        return () => { cancelled = true; layer?.remove(); };
    }, [mapReady, Boolean(job), Boolean(road.lines), riderGps?.[0], riderGps?.[1], latitude, longitude]);

    useEffect(() => {
        if (!mapReady || !job || !road.lines || !road.origin || !map.current) return;
        let cancelled = false;
        let layer: import('leaflet').LayerGroup | undefined;
        void import('leaflet').then(L => {
            if (cancelled || !map.current || !road.lines || !road.origin) return;
            layer = L.layerGroup().addTo(map.current);
            for (const line of road.lines) {
                L.polyline(line, { color: '#FFFFFF', weight: 8, interactive: false }).addTo(layer);
                L.polyline(line, { color: '#E00D42', weight: 5, interactive: false }).addTo(layer);
            }
            L.circleMarker(road.origin, { radius: 8, color: '#FFFFFF', weight: 3, fillColor: '#18181B', fillOpacity: 1 }).addTo(layer).bindTooltip('Route start');
            map.current.fitBounds(L.latLngBounds(road.lines.flat()), { padding: [48, 64], maxZoom: 16, animate: false });
        });
        return () => { cancelled = true; layer?.remove(); };
    }, [mapReady, Boolean(job), road.lines, road.origin]);

    const fit = () => {
        if (!job) {
            map.current?.setView(riderLocation, 16, { animate: false });
        } else if (road.lines) {
            map.current?.fitBounds(road.lines.flat(), { padding: [48, 64], maxZoom: 16, animate: false });
        } else if (coordinates) {
            map.current?.setView(coordinates, 16, { animate: false });
        }
    };

    const content = <>
        {!embedded && (
            <header className="flex flex-wrap items-center justify-between gap-2 p-4 sm:px-5">
                <div className="flex items-center gap-2">
                    <Compass className="h-4 w-4 text-[#E00D42]" />
                    <h2 className="text-base font-semibold">Delivery map</h2>
                </div>
                <span className="text-xs font-bold text-slate-600">
                    {!job ? 'Rider GPS standby' : 'Assigned stop route'}
                </span>
            </header>
        )}
        {!job || coordinates ? (
            <div className={courierClasses('courier-map-surface relative isolate overflow-hidden rounded-[8px] border border-slate-300', !embedded && 'mx-4 sm:mx-5')}>
                <div ref={container} role="region" aria-label={`Map of ${title}`} className="h-80 w-full sm:h-96" />
                <div className="pointer-events-none absolute inset-x-3 top-3 z-[700] flex">
                    <span className="courier-map-label inline-flex max-w-full items-center gap-2 rounded-[8px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800">
                        <MapPin className="h-4 w-4 shrink-0 text-[#E00D42]" aria-hidden="true" />
                        <span className="break-words">{!job ? 'Current rider GPS' : (job.place.name || title)}</span>
                    </span>
                </div>
                <div role="group" aria-label="Map controls" className="absolute bottom-14 right-3 z-[700] flex flex-col overflow-hidden rounded-[8px] border border-slate-300 bg-white shadow-sm">
                    <button type="button" disabled={!mapReady} onClick={() => map.current?.zoomIn(1, { animate: false })} aria-label="Zoom in" className={`${courierButton} h-12 w-12 rounded-none border-0 p-0`}><Plus className="h-5 w-5" aria-hidden="true" /></button>
                    <button type="button" disabled={!mapReady} onClick={() => map.current?.zoomOut(1, { animate: false })} aria-label="Zoom out" className={`${courierButton} h-12 w-12 rounded-none border-0 border-t border-slate-200 p-0`}><Minus className="h-5 w-5" aria-hidden="true" /></button>
                    <button type="button" disabled={!mapReady} onClick={fit} aria-label={!job ? 'Show your location' : 'Show stop'} className={`${courierButton} h-12 w-12 rounded-none border-0 border-t border-slate-200 p-0`}><Route className="h-5 w-5" aria-hidden="true" /></button>
                </div>
            </div>
        ) : (
            <div className="mx-4 rounded-[8px] border border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">{job.preview ? 'Exact pickup pin unlocks once you claim this pickup.' : `No usable saved pin for this stop. ${directions ? 'Use address-based directions for this stop.' : 'Ask your logistics team for the destination.'}`}</div>
        )}
        <div className={courierClasses('space-y-3 pt-3', !embedded && 'px-4 pb-4 sm:px-5')}>
            {!job ? (
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
                        <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#18181B]" />
                            <span>Current rider GPS · Standby (No active orders to deliver)</span>
                        </span>
                    </div>
                </div>
            ) : (
                <p className="text-sm leading-relaxed text-slate-600">{job.place.address || 'Address not provided'}</p>
            )}
            {job && !job.preview && coordinates && (
                <div className="space-y-2 rounded-[8px] border border-slate-300 p-3">
                    <p className="text-xs text-slate-600">Calculates turn-by-turn road route between your current location and this stop prioritizing national highways.</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs font-semibold">Vehicle
                            <select aria-label="Navigation vehicle" disabled={road.active} value={road.mode} onChange={event => road.setMode(event.target.value as RoadMode | '')} className="ml-2 rounded-[8px] border-slate-300 text-sm">
                                <option value="">Choose vehicle</option>
                                <option value="motorcycle">Motorcycle</option>
                                <option value="scooter">Scooter</option>
                                <option value="drive">Car or van</option>
                            </select>
                        </label>
                        {road.active ? (
                            <button type="button" className={courierButton} onClick={road.stop}>Stop route</button>
                        ) : (
                            <button type="button" className={courierButton} onClick={road.start}>Calculate route</button>
                        )}
                        <Link
                            href={courierPath('/navigation')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E00D42] px-3 py-2 text-xs font-bold text-white hover:bg-[#C20836] shadow-xs transition-colors"
                        >
                            <Navigation className="h-3.5 w-3.5" />
                            <span>Launch Fullscreen Navigation</span>
                        </Link>
                    </div>
                    {road.message && <p role="status" className="text-xs text-slate-700">{road.message}</p>}
                </div>
            )}
            <p role="status" className={status === 'error' ? 'text-sm text-amber-800' : 'sr-only'}>
                {status === 'loading' ? 'Loading the street map…' : status === 'error' ? 'Street tiles could not load. Saved addresses remain available.' : 'Street map loaded.'}
            </p>
            {status === 'error' && (
                <button type="button" onClick={() => setAttempt(v => v + 1)} className={courierButton}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />Retry map
                </button>
            )}
            {!embedded && job && directions && (
                <a href={directions} target="_blank" rel="noopener noreferrer" className={courierButton}>
                    External directions
                </a>
            )}
        </div>
    </>;
    return embedded ? <section className="courier-job-map min-w-0" aria-label="Delivery map">{content}</section> : <CourierPanel className="courier-job-map min-w-0 overflow-hidden">{content}</CourierPanel>;
}
