import { FormEvent, useEffect, useRef, useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { ArrowRight, CheckCircle2, ChevronRight, Container, ExternalLink, Package, Truck, Undo2 } from 'lucide-react';
import { HubBadge, HubCategoryTabs, HubEmpty, HubNextStep, HubPageHeader, HubRoute, HubSearch, HubStepRail, InfoHint, hubButton, type HubPlace } from '@/Components/Logistics/Workspace';
import HubPicker from '@/Components/Logistics/HubPicker';
import VehiclePicker from '@/Components/Logistics/VehiclePicker';
import HubMap from '@/Components/Logistics/HubMap';
import { nextTransferHubs, transferSteps } from '@/utils/hubWorkspace';
import { QRCodeSVG } from 'qrcode.react';
import { CapacityMeter, HandlingFields, HandlingSummary, emptyHandling, type Handling } from '@/Components/Logistics/CargoHandling';
import WaybillCamera from '@/Components/WaybillCamera';
import { useBarcodeWedge } from '@/hooks/useBarcodeWedge';
import SharedTripPanel, { type SharedTrip, type TripManifest } from '@/Components/Logistics/SharedTripPanel';
import TransportArrival, { type TransportArrivalState } from '@/Components/Logistics/TransportArrival';
import TransportLoss, { type TransportLossState } from '@/Components/Logistics/TransportLoss';

interface Hub extends HubPlace { id: number; name: string; code: string; tier: string }
interface ReceiptCounts { expected: number; normal_received: number; corrective_expected_received: number; unlisted_received: number; outstanding: number; confirmed_lost?: number }
interface Manifest {
    id: number; reference: string; type: string; direction: string; status: string; version: number; included_count: number;
    source: Hub; destination: Hub; vehicle_plate: string; driver_name: string;
    dispatched_at: string | null; received_at: string | null;
    recoveryUrl?: string | null;
    buyerReturnUrl?: string | null;
    receiptCounts?: ReceiptCounts;
}
interface Detail extends Manifest {
    transportArrival?: TransportArrivalState;
    wholeTransportLoss?: TransportLossState | null;
    cargoCapacity?: { weight_kg: number | null; max_weight_kg: number; loose_count: number; count: number } | null;
    motherBags?: { id: string; reference: string; seal_number: string; status: string }[];
    loadableMotherBags?: { id: string; reference: string; seal_number: string | null; version: number; parcels_count: number }[];
    canManage: boolean; canClose: boolean; canLoad: boolean; canReceive: boolean;
    reviewedHold?: boolean;
    parcels: Array<{ cargo_mode?: string | null; handling?: Handling | null; id: number; tracking_number: string; included: boolean; status: string; received_at: string | null; receipt_condition: string | null;
        corrective_receipt?: { reference: string; received_at: string } | null; handover_hold?: boolean; handover_issue_url?: string | null; confirmed_lost?: boolean }>;
    correctiveReceipts?: Array<{ reference: string; tracking_number: string; original_member_id: number | null; received_at: string; received_by: string;
        original_expected_count: number; original_received_count: number }>;
    discrepancies: Array<{ id: number; reference: string; kind: string; parcel_id: number | null; barcode: string | null; reason: string; recoveryUrl?: string | null }>;
    events: Array<{ id: number; reference: string; type: string; actor: string; actor_role: string; barcode: string | null; reason: string | null; created_at: string }>;
}
interface Props {
    sharedTrip?: SharedTrip | null; tripCandidates?: TripManifest[];
    manifests: { data: Manifest[]; links: Array<{ url: string | null; label: string; active: boolean }> };
    selectedManifest: Detail | null; canCreate: boolean; creationToken: string | null; commandToken: string; basePath: string;
    sourceHubIds?: number[]; hubs: Hub[]; vehicles: Array<{ id: number; hub_id: number; plate_number: string; vehicle_type: string; driver_name: string; capacity_kg?: number }>;
    preparationRoute?: { source_hub_id: number; destination_hub_id: number } | null;
    buyerReturns?: Array<{ id: number; reference: string; barcode: string; source_hub_id: number; destination_hub_id: number; weight_grams: number; recovery_id?: number | null }>;
}
const inputClass = 'mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs text-ink-900 font-medium shadow-2xs placeholder:text-zinc-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15 transition-colors';
const buttonClass = 'inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-ink-900 shadow-2xs hover:bg-zinc-50 hover:border-zinc-400 transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.99] cursor-pointer';
const words = (value: string) => value.replaceAll('_', ' ').replaceAll('-', ' ');
const date = (value: string) => new Date(value).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });

export default function Manifests({ manifests, selectedManifest: selected, canCreate, creationToken, commandToken, basePath, hubs, vehicles, sourceHubIds = [], buyerReturns = [], preparationRoute = null, sharedTrip = null, tripCandidates = [] }: Props) {
    const creation = useForm({ source_hub_id: preparationRoute ? String(preparationRoute.source_hub_id) : sourceHubIds.length === 1 ? String(sourceHubIds[0]) : '', destination_hub_id: preparationRoute ? String(preparationRoute.destination_hub_id) : '', vehicle_id: '', direction: 'outbound', buyer_return_case_id: '', buyer_return_recovery_id: '', creation_token: creationToken ?? '' });
    const [barcode, setBarcode] = useState('');
    const [cargoMode, setCargoMode] = useState('');
    const [handling, setHandling] = useState(emptyHandling);
    const [search, setSearch] = useState('');
    const [manifestCategory, setManifestCategory] = useState<'all' | 'draft' | 'sealed' | 'transit' | 'closed'>('all');
    const [returnSearch, setReturnSearch] = useState('');
    const [bagTagInput, setBagTagInput] = useState('');
    const [bagSealInput, setBagSealInput] = useState('');
    const [bagLoadBusy, setBagLoadBusy] = useState(false);
    const [bagLoadError, setBagLoadError] = useState<string | null>(null);
    const [autoCloseOnReceive, setAutoCloseOnReceive] = useState(true);
    const [lastScanError, setLastScanError] = useState<string | null>(null);
    const outboundInputRef = useRef<HTMLInputElement | null>(null);
    const receivingInputRef = useRef<HTMLInputElement | null>(null);
    const bagTagInputRef = useRef<HTMLInputElement | null>(null);
    const selectReturn = (item: NonNullable<Props['buyerReturns']>[number]) => creation.setData({ ...creation.data, buyer_return_case_id: String(item.id), buyer_return_recovery_id: item.recovery_id ? String(item.recovery_id) : '', source_hub_id: String(item.source_hub_id), destination_hub_id: String(item.destination_hub_id), vehicle_id: '' });
    const draftCount = manifests.data.filter(item => item.status === 'draft').length;
    const sealedCount = manifests.data.filter(item => item.status === 'sealed').length;
    const transitCount = manifests.data.filter(item => item.status === 'dispatched').length;
    const closedCount = manifests.data.filter(item => ['received', 'closed'].includes(item.status)).length;
    const visibleManifests = manifests.data
        .filter(item => {
            if (manifestCategory === 'draft') return item.status === 'draft';
            if (manifestCategory === 'sealed') return item.status === 'sealed';
            if (manifestCategory === 'transit') return item.status === 'dispatched';
            if (manifestCategory === 'closed') return ['received', 'closed'].includes(item.status);
            return true;
        })
        .filter(item => [item.reference, item.source.name, item.destination.name, item.vehicle_plate, item.driver_name, item.status].join(' ').toLowerCase().includes(search.toLowerCase()));
    const [notes, setNotes] = useState('');
    const [kind, setKind] = useState('missing');
    const [parcelId, setParcelId] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const hasCorrections = Boolean(selected?.correctiveReceipts?.length);
    const receiptCounts = selected?.receiptCounts;
    useEffect(() => creation.setData('creation_token', creationToken ?? ''), [creationToken]);
    useEffect(() => { setBarcode(''); setNotes(''); setErrors({}); setLastScanError(null); setBagLoadError(null); setBagTagInput(''); setBagSealInput(''); setCargoMode(''); setHandling(emptyHandling()); }, [selected?.id]);
    const sourceHub = hubs.find(hub => String(hub.id) === creation.data.source_hub_id);
    const destinationHub = hubs.find(hub => String(hub.id) === creation.data.destination_hub_id);
    const sendingHubs = hubs.filter(hub => sourceHubIds.includes(hub.id));
    const requiredVehicleType = sourceHub?.tier === 'regional_mother_hub' && destinationHub?.tier === 'regional_mother_hub' ? 'wing_truck' : 'l300_van';
    const availableVehicles = vehicles.filter(vehicle => String(vehicle.hub_id) === creation.data.source_hub_id && vehicle.vehicle_type === requiredVehicleType);
    const receivingHubs = nextTransferHubs(hubs, sourceHub);
    const purchasedNextHub = preparationRoute && sourceHub?.id === preparationRoute.source_hub_id
        ? hubs.find(hub => hub.id === preparationRoute.destination_hub_id) : null;
    if (purchasedNextHub && !receivingHubs.some(hub => hub.id === purchasedNextHub.id)) receivingHubs.push(purchasedNextHub);
    const nextTitle = !selected ? '' : selected.status === 'closed' ? 'Transfer complete' : selected.reviewedHold ? 'Resolve the linked handover first' : selected.status === 'draft' ? (selected.included_count ? 'Check the loaded parcels, then seal the list' : selected.direction === 'buyer_return' ? 'Sending handler: scan the separate return barcode' : selected.direction === 'recovery' ? 'Sending handler: scan the authorized recovery parcel' : 'Load sealed bags or scan eligible loose cargo') : selected.status === 'sealed' ? 'Sending handler: scan and record departure' : selected.status === 'dispatched' ? 'Receiving handler: verify bags, then scan each parcel' : 'Receiving manager: close the completed transfer';
    const create = (event: FormEvent) => {
        event.preventDefault();
        if (creation.processing) return;
        creation.post(basePath, { preserveScroll: true, onSuccess: () => creation.reset('source_hub_id', 'destination_hub_id', 'vehicle_id') });
    };
    const focusActiveWaybill = () => {
        if (typeof window === 'undefined' || !selected) return;
        window.requestAnimationFrame(() => {
            if (selected.status === 'dispatched' && selected.canReceive) {
                receivingInputRef.current?.focus();
            } else if (selected.status === 'draft' && selected.canLoad) {
                outboundInputRef.current?.focus();
            }
        });
    };
    const command = (action: string, fields: Record<string, string | number | boolean | ReturnType<typeof emptyHandling>> = {}) => {
        if (!selected || pending.current) return;
        pending.current = true;
        setBusy(true);
        setErrors({});
        setLastScanError(null);
        router.post(basePath + '/' + selected.id + '/' + action, { version: selected.version, request_token: commandToken, notes, ...fields }, {
            preserveScroll: true,
            onError: (value) => {
                setErrors(value);
                if (action === 'load' || action === 'receive') {
                    setBarcode('');
                    const firstMsg = Object.values(value).filter(Boolean).join(' ');
                    setLastScanError(firstMsg || 'Scan could not be recorded.');
                }
            },
            onSuccess: () => {
                setBarcode('');
                setNotes('');
                setHandling(emptyHandling());
                setLastScanError(null);
            },
            onFinish: () => {
                pending.current = false;
                setBusy(false);
                if (action === 'load' || action === 'receive') {
                    focusActiveWaybill();
                }
            },
        });
    };
    const loadSealedBag = (bagRef: string, sealNum: string) => {
        if (!selected || pending.current) return;
        const normalizedRef = bagRef.trim().toUpperCase();
        const match = (selected.loadableMotherBags ?? []).find(item => item.reference.toUpperCase() === normalizedRef);
        if (!match) {
            setBagLoadError(`No sealed, unmanifested bag matching "${normalizedRef}" is ready for this route.`);
            return;
        }
        const effectiveSeal = sealNum.trim() || match.seal_number || '';
        if (!effectiveSeal) {
            setBagLoadError('Enter or scan the bag tamper seal number before loading.');
            return;
        }
        pending.current = true;
        setBagLoadBusy(true);
        setBagLoadError(null);
        const motherBagBase = basePath.startsWith('/hub') ? '/hub/mother-bags' : '/mother-bags';
        router.post(`${motherBagBase}/${match.id}/load`, {
            manifest_id: selected.id,
            version: match.version,
            barcode: match.reference,
            seal_number: effectiveSeal,
            request_token: crypto.randomUUID(),
        }, {
            preserveScroll: true,
            onSuccess: () => {
                setBagTagInput('');
                setBagSealInput('');
                setBagLoadError(null);
            },
            onError: (errs) => {
                setBagLoadError(Object.values(errs).filter(Boolean).join(' ') || 'Could not load sealed Mother Bag.');
            },
            onFinish: () => {
                pending.current = false;
                setBagLoadBusy(false);
                window.requestAnimationFrame(() => bagTagInputRef.current?.focus());
            },
        });
    };
    const isReceivingWedge = Boolean(selected && selected.status === 'dispatched' && selected.canReceive);
    const isOutboundWedge = Boolean(selected && selected.status === 'draft' && selected.canLoad && !hasCorrections && !selected.reviewedHold);
    useBarcodeWedge({
        enabled: isReceivingWedge || isOutboundWedge,
        primaryInputId: isReceivingWedge ? 'manifest-receiving-waybill' : 'manifest-outbound-waybill',
        onScan: (code) => {
            const trimmed = code.trim();
            if (!trimmed) return;
            if (isOutboundWedge && /^(BAG|RMB)-/i.test(trimmed)) {
                setBagTagInput(trimmed.toUpperCase());
                const match = (selected?.loadableMotherBags ?? []).find(item => item.reference.toUpperCase() === trimmed.toUpperCase());
                if (match?.seal_number) {
                    setBagSealInput(match.seal_number);
                    loadSealedBag(match.reference, match.seal_number);
                } else {
                    window.requestAnimationFrame(() => bagTagInputRef.current?.focus());
                }
                return;
            }
            if (isReceivingWedge) {
                command('receive', {
                    barcode: trimmed,
                    condition: 'intact',
                    auto_close: autoCloseOnReceive && Boolean(selected?.canClose && !selected.discrepancies.length && !selected.reviewedHold),
                });
            } else if (isOutboundWedge) {
                command('load', { barcode: trimmed, ...(cargoMode ? { cargo_mode: cargoMode, handling } : {}) });
            }
        },
    });
    const fieldError = (message?: string) => message ? <p role="alert" className="mt-1 text-xs font-medium text-red-700">{message}</p> : null;

    return (
        <DashboardLayout title="Manifests">
            <Head title="Manifests" />
            <div className="space-y-6">
                <HubPageHeader
                    title="Transfers & manifests"
                    roleLabel="Hub-to-hub dispatch and receiving"
                    icon={Truck}
                    actions={<Link className={hubButton} href={route('hub.mother-bags.index')}><Container className="h-4 w-4" />Mother Bags</Link>}
                />

                <SharedTripPanel trip={sharedTrip} candidates={tripCandidates} selectedId={selected?.id ?? null} token={commandToken} basePath={basePath} />
                {selected && (
                    <>
                        <HubStepRail steps={transferSteps(selected.status, selected.included_count > 0)} />
                        <HubNextStep title={nextTitle} tone={selected.status === 'closed' ? 'success' : selected.reviewedHold ? 'warning' : 'brand'} icon={selected.status === 'closed' ? CheckCircle2 : ArrowRight}>
                            <span>
                                {selected.status === 'closed'
                                    ? 'All required receiving evidence is retained below.'
                                    : `${selected.source.name} → ${selected.destination.name}`}
                            </span>
                        </HubNextStep>
                    </>
                )}

                {/* Dispatch Trip Builder */}
                {canCreate && !selected && (
                    <section className="rounded-card border border-line-200 bg-white">
                        <header className="px-5 pt-5 sm:px-6">
                            <h2 className="text-lg font-semibold text-ink-900">New transfer</h2>
                        </header>
                        <form onSubmit={create} className="p-5 sm:p-6 space-y-6">
                            {/* Compact 3-option segmented/card selector */}
                            <fieldset>
                                <legend className="mb-2 text-[13px] font-medium text-ink-700">What is moving?</legend>
                                <div className="grid gap-3 sm:grid-cols-3">
                                    {[
                                        { value: 'outbound', title: 'Delivery to buyer', detail: 'Normal hub-to-hub transfer', icon: Truck },
                                        { value: 'return', title: 'Failed-delivery return', detail: 'Follow the saved reverse route', icon: Undo2 },
                                        { value: 'buyer_return', title: 'Buyer item return', detail: 'A separate accepted return', icon: Package },
                                    ].map(option => (
                                        <label
                                            key={option.value}
                                            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all focus-within:ring-2 focus-within:ring-[#121316]/15 ${
 creation.data.direction === option.value
 ? 'border-brand-500 bg-rose-50/40 shadow-xs ring-1 ring-brand-500/20'
 : 'border-zinc-200/90 bg-white hover:bg-zinc-50/60 shadow-2xs'
 }`}
                                        >
                                            <input
                                                type="radio"
                                                name="transfer-direction"
                                                value={option.value}
                                                checked={creation.data.direction === option.value}
                                                onChange={() =>
                                                    creation.setData({
                                                        ...creation.data,
                                                        direction: option.value,
                                                        buyer_return_case_id: '',
                                                        buyer_return_recovery_id: '',
                                                        source_hub_id: sourceHubIds.length === 1 ? String(sourceHubIds[0]) : '',
                                                        destination_hub_id: '',
                                                        vehicle_id: '',
                                                    })
                                                }
                                                className="sr-only"
                                            />
                                            <option.icon className={`mt-0.5 h-4 w-4 shrink-0 ${creation.data.direction === option.value ? 'text-ink-900' : 'text-zinc-400'}`} />
                                            <span>
                                                <span className="block text-xs font-bold text-ink-900">{option.title}</span>
                                                <span className="mt-0.5 block text-xs leading-5 text-zinc-500">{option.detail}</span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                                {fieldError(creation.errors.direction)}
                            </fieldset>

                            {creation.data.direction === 'buyer_return' && (
                                <fieldset className="space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/30 p-4">
                                    <legend className="mb-2 text-xs font-bold text-ink-900">Accepted buyer return</legend>
                                    <div onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}>
                                        <HubSearch
                                            label="Find a received return"
                                            value={returnSearch}
                                            placeholder="Scan return barcode or search"
                                            onChange={value => {
                                                setReturnSearch(value);
                                                const match = buyerReturns.find(item => item.barcode.toUpperCase() === value.trim().toUpperCase());
                                                if (match) selectReturn(match);
                                            }}
                                        />
                                    </div>
                                    <div className="grid max-h-64 gap-2.5 overflow-y-auto sm:grid-cols-2">
                                        {buyerReturns
                                            .filter(item => `${item.reference} ${item.barcode}`.toLowerCase().includes(returnSearch.toLowerCase()))
                                            .map(item => (
                                                <label
                                                    key={item.id}
                                                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 shadow-xs transition-colors ${
 creation.data.buyer_return_case_id === String(item.id)
 ? 'border-brand-500 bg-rose-50/40 ring-1 ring-brand-500/20'
 : 'border-zinc-200/90 bg-white hover:bg-zinc-50'
 }`}
                                                >
                                                    <input
                                                        type="radio"
                                                        required
                                                        name="buyer-return-case"
                                                        value={item.id}
                                                        checked={creation.data.buyer_return_case_id === String(item.id)}
                                                        onChange={() => selectReturn(item)}
                                                        className="mt-1 border-zinc-300 text-ink-900 focus:ring-[#121316]"
                                                    />
                                                    <Package className="mt-1 h-4 w-4 shrink-0 text-zinc-400" />
                                                    <span className="min-w-0">
                                                        <span className="block text-xs sm:text-sm font-bold text-ink-900">Return #{item.id}</span>
                                                        <span className="mt-1 block break-words text-xs tabular-nums text-zinc-600">{item.barcode}</span>
                                                        <span className="mt-1 block text-xs text-zinc-500">
                                                            {item.reference} · {(item.weight_grams / 1000).toFixed(3)} kg{item.recovery_id ? ' · Authorized recovery' : ''}
                                                        </span>
                                                    </span>
                                                </label>
                                            ))}
                                    </div>
                                    {!buyerReturns.length && (
                                        <p className="rounded-xl border border-dashed border-zinc-200 bg-white p-5 text-center text-xs leading-6 text-zinc-500">
                                            No received buyer returns need a transfer from your sending hubs.
                                        </p>
                                    )}
                                    <p className="text-xs leading-5 text-zinc-500">
                                        Scanning selects the return. Choose its vehicle and prepare its exact next leg below.
                                    </p>
                                    {fieldError(creation.errors.buyer_return_case_id)}
                                    {fieldError(creation.errors.buyer_return_recovery_id)}
                                </fieldset>
                            )}

                            {/* 2-Column Layout: Left Controls + Right HubMap Preview */}
                            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                                <div className="space-y-5">
                                    <div className="grid items-start gap-4 sm:grid-cols-2">
                                        {sendingHubs.length === 1 && sourceHub ? (
                                            <div>
                                                <p className="mb-1.5 text-[13px] font-medium text-ink-700">Sending hub</p>
                                                <p className="rounded-control bg-surface-100 px-3 py-2.5 text-sm font-medium text-ink-900">{sourceHub.name} <span className="font-normal text-ink-500">· {sourceHub.code}</span></p>
                                            </div>
                                        ) : (
                                            <HubPicker
                                                label="Sending hub"
                                                hubs={sendingHubs}
                                                value={creation.data.source_hub_id}
                                                disabled={creation.data.direction === 'buyer_return'}
                                                onChange={id => creation.setData({ ...creation.data, source_hub_id: id, destination_hub_id: '', vehicle_id: '' })}
                                                error={creation.errors.source_hub_id}
                                            />
                                        )}
                                        <HubPicker
                                            label="Receiving hub"
                                            hubs={receivingHubs}
                                            value={creation.data.destination_hub_id}
                                            disabled={!sourceHub || creation.data.direction === 'buyer_return'}
                                            onChange={id => creation.setData({ ...creation.data, destination_hub_id: id, vehicle_id: '' })}
                                            error={creation.errors.destination_hub_id}
                                        />
                                    </div>

                                    {sourceHub && destinationHub && <HubRoute stops={[sourceHub, destinationHub]} label="Selected transfer route" />}

                                    {sourceHub && destinationHub ? (
                                        availableVehicles.length ? (
                                            <VehiclePicker
                                                vehicles={availableVehicles}
                                                value={creation.data.vehicle_id}
                                                onChange={id => creation.setData('vehicle_id', id)}
                                                error={creation.errors.vehicle_id}
                                            />
                                        ) : (
                                            <HubNextStep title={`No available ${requiredVehicleType === 'wing_truck' ? 'wing truck' : 'closed van'} at this sending hub`} tone="warning">
                                                <p>Assign an approved driver to a truck at the sending hub, then have the rider go on duty.</p><Link href={route('hub.fleet', { hub_id: creation.data.source_hub_id })} className="mt-2 inline-block font-semibold text-brand-700 underline">Open Fleet &amp; drivers</Link>
                                            </HubNextStep>
                                        )
                                    ) : (
                                        <p className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/40 p-5 text-center text-xs leading-6 text-zinc-500">
                                            Choose both hubs to see available vehicles.
                                        </p>
                                    )}

                                    <div className="pt-2 border-t border-zinc-100">
                                        {fieldError(creation.errors.creation_token)}
                                        {Object.entries(creation.errors)
                                            .filter(([key]) => !['source_hub_id', 'destination_hub_id', 'vehicle_id', 'creation_token'].includes(key))
                                            .map(([key, message]) => (
                                                <p key={key} role="alert" className="text-xs text-red-700">{message}</p>
                                            ))}
                                        <button
                                            disabled={creation.processing || !sourceHub || !destinationHub || !creation.data.vehicle_id || !availableVehicles.length}
                                            className="rounded border border-brand-600 bg-brand-500 hover:bg-brand-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition active:scale-[0.99] disabled:opacity-50"
                                        >
                                            Prepare manifest
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2.5">
                                    <HubMap
                                        hubs={hubs}
                                        routeIds={sourceHub && destinationHub ? [sourceHub.id, destinationHub.id] : undefined}
                                        selectedId={destinationHub?.id ?? sourceHub?.id}
                                        onSelect={hub => {
                                            if (creation.data.direction === 'buyer_return') return;
                                            if (sourceHub && receivingHubs.some(item => item.id === hub.id))
                                                creation.setData({ ...creation.data, destination_hub_id: String(hub.id), vehicle_id: '' });
                                            else if (sendingHubs.some(item => item.id === hub.id))
                                                creation.setData({ ...creation.data, source_hub_id: String(hub.id), destination_hub_id: '', vehicle_id: '' });
                                        }}
                                        className="h-64 overflow-hidden rounded-card border border-line-200"
                                    />
                                </div>
                            </div>
                        </form>
                    </section>
                )}

                {/* Master-Detail Split */}
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[340px_1fr]">
                    {/* Left: Recorded Transfers List */}
                    <section className="rounded-xl border border-zinc-200/90 bg-white shadow-xs overflow-hidden">
                        <header className="flex items-center justify-between gap-3 px-5 pt-5">
                            <h2 className="text-base font-semibold text-ink-900">Transfers</h2>
                            {selected && <Link href={basePath} className="text-[13px] font-medium text-ink-900 underline decoration-line-300 underline-offset-4 hover:decoration-ink-900">All manifests</Link>}
                        </header>
                        <div className="space-y-3 px-3.5 pt-3">
                            <HubSearch label="Search loaded transfers" value={search} onChange={setSearch} placeholder="Hub, plate or manifest" />
                            <HubCategoryTabs
                                label="Filter manifests"
                                activeId={manifestCategory}
                                onChange={(id) => setManifestCategory(id as 'all' | 'draft' | 'sealed' | 'transit' | 'closed')}
                                tabs={[
                                    { id: 'all', label: 'All', count: manifests.data.length },
                                    { id: 'draft', label: 'Draft', count: draftCount },
                                    { id: 'sealed', label: 'Sealed', count: sealedCount },
                                    { id: 'transit', label: 'Moving', count: transitCount },
                                    { id: 'closed', label: 'Done', count: closedCount },
                                ]}
                            />
                        </div>
                        <div className="space-y-2 p-3">
                            {!manifests.data.length && <p className="py-6 text-center text-sm text-ink-600">No transfers yet.</p>}
                            {visibleManifests.map(manifest => (
                                <Link
                                    key={manifest.id}
                                    href={basePath + '/' + manifest.id}
                                    className={'group relative block rounded-control border px-3 py-3 pr-9 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 ' + (selected?.id === manifest.id ? 'border-brand-500 bg-brand-50' : 'border-line-200 bg-white hover:border-ink-400 hover:bg-surface-50')}
                                >
                                    <ChevronRight aria-hidden="true" className={'absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-transform group-hover:translate-x-0.5 ' + (selected?.id === manifest.id ? 'text-brand-500' : 'text-ink-400')} />
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-sm font-semibold tabular-nums text-ink-900">Transfer #{manifest.id}</span>
                                        <HubBadge tone={manifest.status === 'closed' ? 'success' : manifest.status === 'dispatched' ? 'brand' : 'neutral'}>
                                            {words(manifest.status)}
                                        </HubBadge>
                                    </div>
                                    <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-ink-700">
                                        <span className="truncate">{manifest.source.name}</span>
                                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                                        <span className="truncate">{manifest.destination.name}</span>
                                    </p>
                                    <p className="mt-0.5 text-xs text-ink-600">{manifest.vehicle_plate} · {manifest.included_count} {manifest.included_count === 1 ? 'parcel' : 'parcels'}</p>
                                </Link>
                            ))}
                            {!visibleManifests.length && manifests.data.length > 0 && (
                                <p className="py-6 text-center text-sm text-ink-600">No transfers match.</p>
                            )}
                            {manifests.links.filter(link => link.url).length > 1 && (
                                <nav aria-label="Manifest pages" className="pt-2 flex flex-wrap gap-2">
                                    {manifests.links.filter(link => link.url).map((link, index) => (
                                        <Link key={index} href={link.url!} aria-current={link.active ? 'page' : undefined} className={buttonClass}>
                                            {link.label.replace(/&laquo;|&raquo;/g, '').trim()}
                                        </Link>
                                    ))}
                                </nav>
                            )}
                        </div>
                    </section>

                    {/* Right: Selected Manifest Inspector */}
                    {selected ? (
                        <section className="min-w-0 rounded-card border border-line-200 bg-white">
                            <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-xl font-bold tabular-nums text-ink-900">Transfer #{selected.id}</h2>
                                        <HubBadge tone={selected.status === 'closed' ? 'success' : selected.status === 'dispatched' ? 'brand' : 'neutral'}>
                                            {words(selected.status)}
                                        </HubBadge>
                                    </div>
                                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-700">
                                        <span className="flex items-center gap-1.5"><Truck className="h-4 w-4 text-ink-400" aria-hidden="true" />{selected.vehicle_plate} · {selected.driver_name}</span>
                                        <span className="capitalize text-ink-500">· {words(selected.direction)} · {words(selected.type)}</span>
                                    </p>
                                    {(selected.dispatched_at || selected.received_at) && (
                                        <p className="mt-0.5 text-[13px] text-ink-600">
                                            {selected.dispatched_at && <>Departed {date(selected.dispatched_at)}</>}
                                            {selected.dispatched_at && selected.received_at && ' · '}
                                            {selected.received_at && <>Received {date(selected.received_at)}</>}
                                        </p>
                                    )}
                                    <details className="mt-2 text-[13px] text-ink-600">
                                        <summary className="w-fit cursor-pointer font-medium text-ink-700 underline decoration-line-300 underline-offset-4">
                                            Reference &amp; QR
                                        </summary>
                                        <div className="mt-3 w-fit max-w-full rounded-control border border-line-200 bg-white p-4">
                                            <QRCodeSVG value={selected.reference} size={96} />
                                            <p className="mt-3 break-all text-xs tabular-nums text-zinc-600">{selected.reference}</p>
                                        </div>
                                    </details>
                                </div>
                                {selected.buyerReturnUrl && (
                                    <Link href={selected.buyerReturnUrl} className={hubButton}>Open buyer return</Link>
                                )}
                            </header>

                            <div className="p-5 sm:p-6 space-y-5">
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                    <div className="min-w-0 flex-1"><HubRoute stops={[selected.source, selected.destination]} /></div>
                                    {selected.source.latitude && selected.source.longitude && selected.destination.latitude && selected.destination.longitude && (
                                        <a
                                            href={`https://www.google.com/maps/dir/?api=1&origin=${selected.source.latitude},${selected.source.longitude}&destination=${selected.destination.latitude},${selected.destination.longitude}&travelmode=driving`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            aria-label="Open transfer directions"
                                            title="Open transfer directions"
                                            className="inline-flex h-10 w-10 shrink-0 self-end sm:self-auto items-center justify-center rounded-full border border-line-300 bg-white text-ink-700 hover:border-ink-400 hover:bg-surface-100 hover:text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
                                        >
                                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                                        </a>
                                    )}
                                </div>
                                {selected.transportArrival && <TransportArrival value={selected.transportArrival} manifestId={selected.id} version={selected.version} driver={selected.driver_name} plate={selected.vehicle_plate} basePath={basePath} />}
                                {selected.wholeTransportLoss && <TransportLoss value={selected.wholeTransportLoss} manifestId={selected.id} version={selected.version} basePath={basePath} />}
                                {selected.cargoCapacity && <section aria-label="Vehicle cargo capacity" className="rounded-xl border border-zinc-200/90 bg-zinc-50/60 p-4"><h3 className="mb-3 text-sm font-bold text-ink-900">Vehicle cargo · {selected.cargoCapacity.loose_count} loose parcels</h3><CapacityMeter label="Total retained cargo weight" value={selected.cargoCapacity.weight_kg} max={selected.cargoCapacity.max_weight_kg} unit="kg" /></section>}

                                {selected.recoveryUrl && (
                                    <Link href={selected.recoveryUrl} className="inline-block text-xs font-bold text-ink-900 underline underline-offset-4 hover:text-zinc-700">
                                        View this parcel recovery case →
                                    </Link>
                                )}

                                {selected.reviewedHold && (
                                    <p role="status" className="flex items-center gap-1 rounded-control bg-warning-soft px-3.5 py-2.5 text-[13px] font-medium text-warning">
                                        Paused for a reviewed handover
                                        <InfoHint>List changes, departure and closure stay paused until the actual recovery receipt. Other unheld expected parcels may still be received.</InfoHint>
                                    </p>
                                )}

                                {receiptCounts && (() => {
                                    const parts = [
                                        { label: 'Recorded receipts', value: receiptCounts.normal_received, bar: 'bg-success' },
                                        { label: 'Corrective receipts', value: receiptCounts.corrective_expected_received, bar: 'bg-info' },
                                        { label: 'Unlisted receipts', value: receiptCounts.unlisted_received, bar: 'bg-warning' },
                                        ...(receiptCounts.confirmed_lost ? [{ label: 'Confirmed lost', value: receiptCounts.confirmed_lost, bar: 'bg-brand-500' }] : []),
                                        { label: 'Still awaiting', value: receiptCounts.outstanding, bar: 'bg-line-300' },
                                    ];
                                    const total = Math.max(1, parts.reduce((sum, part) => sum + part.value, 0));
                                    const received = receiptCounts.normal_received + receiptCounts.corrective_expected_received;
                                    return (
                                        <section aria-label="Actual manifest receipts" className="rounded-control border border-line-200 p-4">
                                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                                <p className="text-sm text-ink-700"><span className="text-xl font-bold tabular-nums text-ink-900">{received}</span> of <span className="font-medium tabular-nums">{receiptCounts.expected}</span> received</p>
                                                <p className="text-[13px] text-ink-600">Original expected <span className="font-medium tabular-nums text-ink-900">{receiptCounts.expected}</span></p>
                                            </div>
                                            <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-100" role="img" aria-label={parts.map(part => `${part.value} ${part.label.toLowerCase()}`).join(', ')}>
                                                {parts.filter(part => part.value > 0).map(part => <span key={part.label} className={`h-full ${part.bar}`} style={{ width: `${(part.value / total) * 100}%` }} />)}
                                            </div>
                                            <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
                                                {parts.map(part => (
                                                    <div key={part.label} className="flex items-center gap-1.5">
                                                        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${part.bar}`} />
                                                        <dt className="text-ink-600">{part.label}</dt>
                                                        <dd className="font-medium tabular-nums text-ink-900">{part.value}</dd>
                                                    </div>
                                                ))}
                                            </dl>
                                        </section>
                                    );
                                })()}

                                {hasCorrections && (
                                    <p role="status" className="flex items-center gap-1 rounded-control bg-info-soft px-3.5 py-2.5 text-[13px] font-medium text-info">
                                        This transfer has corrective receipts
                                        <InfoHint>Corrective receipts record current arrival. The original parcel list and any missing departure records are retained. Unlisted receipts stay separate; unresolved parcels and discrepancies still need their own evidence.</InfoHint>
                                    </p>
                                )}

                                {selected.direction === 'outbound' || selected.direction === 'return' ? (
                                    <section className="rounded-control border border-line-200 p-4">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                                                <Container className="h-4 w-4 text-ink-500" aria-hidden="true" />
                                                Sealed Mother Bags {!!selected.motherBags?.length && <span className="font-normal text-ink-500">· {selected.motherBags.length}</span>}
                                                <InfoHint>{selected.status === 'draft'
                                                    ? 'Parcels load together when their sealed master tag is scanned in Mother Bags.'
                                                    : 'Verify each arriving bag seal in Mother Bags before scanning its individual parcels here.'}</InfoHint>
                                            </h3>
                                            <Link href={route('hub.mother-bags.index')} className={hubButton}>Open bag workspace</Link>
                                        </div>
                                        {!!selected.motherBags?.length && (
                                            <ul className="mt-2 divide-y divide-line-200">
                                                {selected.motherBags.map(bag => (
                                                    <li key={bag.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                                        <Link href={route('hub.mother-bags.index', { bag: bag.id })} className="text-xs tabular-nums font-bold text-ink-900 hover:text-zinc-700 underline underline-offset-4">
                                                            {bag.reference} · Seal {bag.seal_number}
                                                        </Link>
                                                        <HubBadge tone={bag.status === 'opened' || bag.status === 'received' ? 'success' : 'neutral'}>
                                                            {words(bag.status)}
                                                        </HubBadge>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                        {selected.status === 'draft' && selected.canLoad && !hasCorrections && !selected.reviewedHold && (
                                            <div className="mt-3 border-t border-line-200 pt-3 space-y-3">
                                                <form
                                                    onSubmit={event => { event.preventDefault(); loadSealedBag(bagTagInput, bagSealInput); }}
                                                    className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                                                >
                                                    <label className="text-xs font-semibold text-ink-900">
                                                        Scan sealed Mother Bag tag
                                                        <input
                                                            ref={bagTagInputRef}
                                                            autoComplete="off"
                                                            spellCheck={false}
                                                            placeholder="BAG-..."
                                                            readOnly={bagLoadBusy}
                                                            className={`${inputClass} tabular-nums`}
                                                            value={bagTagInput}
                                                            onChange={event => setBagTagInput(event.target.value)}
                                                        />
                                                    </label>
                                                    <label className="text-xs font-semibold text-ink-900">
                                                        Seal number
                                                        <input
                                                            autoComplete="off"
                                                            spellCheck={false}
                                                            placeholder="SL-..."
                                                            readOnly={bagLoadBusy}
                                                            className={`${inputClass} tabular-nums`}
                                                            value={bagSealInput}
                                                            onChange={event => setBagSealInput(event.target.value)}
                                                        />
                                                    </label>
                                                    <button
                                                        type="submit"
                                                        disabled={bagLoadBusy || !bagTagInput.trim()}
                                                        className={`${buttonClass} h-[34px]`}
                                                    >
                                                        {bagLoadBusy ? 'Loading…' : 'Load bag'}
                                                    </button>
                                                </form>
                                                {bagLoadError && (
                                                    <p role="alert" className="rounded-control border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{bagLoadError}</p>
                                                )}
                                                {!!selected.loadableMotherBags?.length && (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-xs font-medium text-ink-600">Ready to load:</span>
                                                        {selected.loadableMotherBags.map(readyBag => (
                                                            <button
                                                                key={readyBag.id}
                                                                type="button"
                                                                disabled={bagLoadBusy}
                                                                onClick={() => loadSealedBag(readyBag.reference, readyBag.seal_number ?? '')}
                                                                className="inline-flex items-center gap-1.5 rounded-chip border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition cursor-pointer disabled:opacity-50"
                                                            >
                                                                <span className="tabular-nums">{readyBag.reference}</span>
                                                                <span className="text-brand-600">({readyBag.parcels_count})</span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </section>
                                ) : null}

                                {Object.entries(errors).map(([key, message]) => (
                                    <p key={key} role="alert" className="text-xs font-medium text-red-700">{message}</p>
                                ))}

                                {((selected.status === 'draft' && selected.canLoad) || (['dispatched', 'received'].includes(selected.status) && selected.canReceive)) && (
                                    <WaybillCamera key={selected.id + ':' + selected.status} onScan={setBarcode} disabled={busy} />
                                )}

                                {selected.status === 'draft' && selected.canLoad && !hasCorrections && !selected.reviewedHold && (
                                    <details open={selected.direction === 'buyer_return' || Boolean(selected.recoveryUrl)} className="overflow-hidden rounded-control border border-line-200 bg-white">
                                        <summary className="cursor-pointer px-5 py-3.5 text-sm font-medium text-ink-900 hover:bg-surface-50">
                                            Individual loading &amp; loose cargo
                                        </summary>
                                        <div className="border-t border-line-200 p-5">
                                            {selected.cargoCapacity && ['outbound', 'return'].includes(selected.direction) && <div className="mb-4 space-y-3">
                                                <label className="block text-xs font-semibold text-slate-700">Cargo type<select className={inputClass} value={cargoMode} onChange={event => setCargoMode(event.target.value)} disabled={busy}><option value="">Historical individual parcel</option><option value="loose">Loose cargo — over 15 kg or a side over 60 cm</option></select></label>
                                                {cargoMode === 'loose' && <HandlingFields value={handling} onChange={setHandling} disabled={busy} required />}
                                            </div>}
                                            {lastScanError && (
                                                <div role="alert" className="mb-3 rounded-control border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                                                    {lastScanError}
                                                </div>
                                            )}
                                            <form onSubmit={event => { event.preventDefault(); command('load', { barcode, ...(cargoMode ? { cargo_mode: cargoMode, handling } : {}) }); }} className="flex flex-wrap items-end gap-3">
                                                <label className="min-w-0 flex-1 text-xs font-bold text-ink-900">
                                                    Actual outbound waybill
                                                    <input id="manifest-outbound-waybill" ref={outboundInputRef} required maxLength={255} readOnly={busy} aria-busy={busy} autoComplete="off" spellCheck={false} className={inputClass} value={barcode} onChange={event => setBarcode(event.target.value)} />
                                                </label>
                                                <button disabled={busy} className={buttonClass}>Record outbound scan</button>
                                            </form>
                                        </div>
                                    </details>
                                )}

                                {selected.status === 'dispatched' && selected.canReceive && (
                                    <div className="space-y-2.5">
                                        {lastScanError && (
                                            <div role="alert" className="rounded-control border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                                                {lastScanError}
                                            </div>
                                        )}
                                        <form onSubmit={event => { event.preventDefault(); command('receive', { barcode, condition: 'intact', auto_close: autoCloseOnReceive && Boolean(selected.canClose && !selected.discrepancies.length && !selected.reviewedHold) }); }} className="flex flex-wrap items-end gap-3">
                                            <label className="min-w-0 flex-1 text-xs font-bold text-ink-900">
                                                Actual arriving waybill
                                                <input id="manifest-receiving-waybill" ref={receivingInputRef} autoFocus required maxLength={255} readOnly={busy} aria-busy={busy} autoComplete="off" spellCheck={false} className={inputClass} value={barcode} onChange={event => setBarcode(event.target.value)} />
                                            </label>
                                            <button disabled={busy} className={buttonClass}>Record parcel receipt</button>
                                        </form>
                                        {selected.canClose && !selected.discrepancies.length && !selected.reviewedHold && (
                                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-700">
                                                <input type="checkbox" checked={autoCloseOnReceive} onChange={event => setAutoCloseOnReceive(event.target.checked)} className="rounded-chip border-line-300 text-brand-500 focus:ring-brand-500" />
                                                Auto-close manifest when last expected parcel is received
                                            </label>
                                        )}
                                    </div>
                                )}

                                {selected.status !== 'closed' && (selected.canManage || selected.canLoad || selected.canReceive) && (
                                    <label className="block text-xs font-bold text-ink-900">
                                        Notes or correction reason
                                        <textarea maxLength={1000} disabled={busy} rows={2} className={inputClass} value={notes} onChange={event => setNotes(event.target.value)} />
                                    </label>
                                )}

                                <div className="flex flex-wrap gap-2.5">
                                    {selected.canManage && selected.status === 'draft' && !hasCorrections && !selected.reviewedHold && (
                                        <button disabled={busy || !selected.included_count} onClick={() => command('seal')} className={buttonClass}>Seal parcel list</button>
                                    )}
                                    {selected.canManage && selected.status === 'sealed' && !hasCorrections && !selected.reviewedHold && !sharedTrip && (
                                        <button disabled={busy || !notes.trim()} onClick={() => command('reopen')} className={buttonClass}>Reopen with reason</button>
                                    )}
                                    {selected.canLoad && selected.status === 'sealed' && !hasCorrections && !selected.reviewedHold && !sharedTrip && (
                                        <button disabled={busy} onClick={() => command('dispatch')} className="rounded-lg bg-brand-500 hover:bg-brand-600 px-5 py-2 text-xs font-bold text-white shadow-xs transition active:scale-[0.99] disabled:opacity-50">
                                            Record departure
                                        </button>
                                    )}
                                    {selected.canClose && (selected.status === 'received' || selected.status === 'dispatched' && !!receiptCounts?.confirmed_lost && receiptCounts.outstanding === 0) && (
                                        <button disabled={busy || selected.discrepancies.length > 0 || selected.reviewedHold} onClick={() => command('close')} className={buttonClass}>{receiptCounts?.confirmed_lost ? 'Close accounted manifest' : 'Close received manifest'}</button>
                                    )}
                                    {selected.canClose && selected.status !== 'closed' && hasCorrections && (
                                        <button disabled={busy || !notes.trim() || selected.discrepancies.length > 0 || receiptCounts?.outstanding !== 0 || selected.reviewedHold} onClick={() => command('close-recovery')} className={buttonClass}>
                                            Close reviewed recovery
                                        </button>
                                    )}
                                </div>

                                {(['dispatched', 'received'].includes(selected.status) || (hasCorrections && selected.status !== 'closed')) && selected.canReceive && (
                                    <details className="overflow-hidden rounded-control border border-line-200 bg-white">
                                        <summary className="cursor-pointer px-5 py-3.5 text-sm font-medium text-ink-900 hover:bg-surface-50">
                                            Report an arrival problem
                                        </summary>
                                        <div className="border-t border-line-200 p-5">
                                            <form className="space-y-3.5" onSubmit={event => { event.preventDefault(); command('report-discrepancy', { kind, ...(kind === 'missing' ? { parcel_id: parcelId } : { barcode }) }); }}>
                                                <label className="block text-xs font-bold text-ink-900">
                                                    Observed issue
                                                    <select className={inputClass} value={kind} disabled={busy} onChange={event => setKind(event.target.value)}>
                                                        {['missing', 'extra', 'duplicate', 'damaged', 'wrong_hub'].map(value => (
                                                            <option key={value} value={value}>{words(value)}</option>
                                                        ))}
                                                    </select>
                                                </label>
                                                {kind === 'missing' ? (
                                                    <label className="block text-xs font-bold text-ink-900">
                                                        Expected parcel
                                                        <select required className={inputClass} value={parcelId} disabled={busy} onChange={event => setParcelId(event.target.value)}>
                                                            <option value="">Choose missing parcel</option>
                                                            {selected.parcels
                                                                .filter(parcel => parcel.included && !parcel.received_at && !parcel.corrective_receipt && !parcel.confirmed_lost)
                                                                .map(parcel => (
                                                                    <option key={parcel.id} value={parcel.id}>{parcel.tracking_number}</option>
                                                                ))}
                                                        </select>
                                                    </label>
                                                ) : (
                                                    <label className="block text-xs font-bold text-ink-900">
                                                        Actual observed waybill
                                                        <input required maxLength={255} className={inputClass} disabled={busy} autoComplete="off" spellCheck={false} value={barcode} onChange={event => setBarcode(event.target.value)} />
                                                    </label>
                                                )}
                                                <button disabled={busy || !notes.trim()} className={buttonClass}>Record discrepancy with reason</button>
                                            </form>
                                        </div>
                                    </details>
                                )}

                                {selected.discrepancies.length > 0 && (
                                    <section aria-label="Unresolved discrepancies" className="rounded-xl border border-amber-200 bg-amber-50/80 p-5 shadow-xs">
                                        <h3 className="text-xs sm:text-sm font-bold text-ink-900">Unresolved discrepancies</h3>
                                        <ul className="mt-3.5 space-y-3">
                                            {selected.discrepancies.map(issue => (
                                                <li key={issue.id} className="border-b border-amber-200/80 pb-3">
                                                    <p className="text-xs sm:text-sm font-bold capitalize text-amber-950">
                                                        {words(issue.kind)}{issue.barcode && ' · ' + issue.barcode}
                                                    </p>
                                                    <p className="mt-1 text-xs text-zinc-700">{issue.reason}</p>
                                                    <p className="mt-1 break-all text-xs tabular-nums text-zinc-500">{issue.reference}</p>
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        {issue.recoveryUrl && <Link href={issue.recoveryUrl} className={buttonClass}>Review actual parcel recovery</Link>}
                                                        {selected.canReceive && ['extra', 'wrong_hub'].includes(issue.kind) && (
                                                            <button disabled={busy || !notes.trim() || !barcode.trim()} className={buttonClass} onClick={() => command('correct-discrepancy', { source_event_id: issue.id, barcode })}>
                                                                Record corrected waybill
                                                            </button>
                                                        )}
                                                        {selected.canClose && (
                                                            <button disabled={busy || !notes.trim()} className={buttonClass} onClick={() => command('resolve-discrepancy', { source_event_id: issue.id })}>
                                                                Resolve using supporting receipt
                                                            </button>
                                                        )}
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                        <p className="mt-3 text-xs text-zinc-600">
                                            Use a recording correction only when the original waybill entry was wrong. It requires the correctly identified parcel's actual receipt and an assigned receiving handler's reason. A note alone never resolves missing custody.
                                        </p>
                                    </section>
                                )}

                                <p className="text-xs text-zinc-500 font-medium">
                                    The sealed list cannot change. Preparation and assignment do not transfer parcel custody; recorded departure and receiving scans establish each handoff.
                                </p>

                                <div className="overflow-x-auto rounded-xl border border-zinc-200/90">
                                    <table className="w-full min-w-[540px] text-left text-xs">
                                        <caption className="px-5 py-3.5 text-left font-bold text-ink-900 border-b border-zinc-100 bg-zinc-50/40">Parcel list</caption>
                                        <thead className="bg-zinc-50/30 border-b border-zinc-100 text-zinc-500 font-semibold">
                                            <tr>
                                                <th className="px-5 py-3">Waybill</th>
                                                <th className="px-5 py-3">Current state</th>
                                                <th className="px-5 py-3">Receipt</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-zinc-100">
                                            {selected.parcels.map(parcel => (
                                                <tr key={parcel.id} className="hover:bg-zinc-50/50 transition-colors">
                                                    <td className="px-5 py-3.5">
                                                        <p className="break-all tabular-nums font-bold text-ink-900">{parcel.tracking_number}</p><span className="text-xs font-semibold text-zinc-600">{parcel.cargo_mode === 'loose' ? 'Loose cargo · individual unloading' : parcel.cargo_mode === 'bag' ? 'Sealed bag member' : 'Original transport record'}</span><HandlingSummary value={parcel.handling} />
                                                        {!parcel.included && <p className="text-xs text-zinc-500 font-medium">Removed from draft</p>}
                                                        {parcel.included && selected.canManage && selected.status === 'draft' && !hasCorrections && !selected.reviewedHold && (
                                                            <button disabled={busy || !notes.trim() || parcel.cargo_mode === 'bag'} onClick={() => command('remove', { parcel_id: parcel.id })} className="mt-1 text-xs font-bold text-red-700 hover:text-red-800 disabled:opacity-50">
                                                                Remove with reason
                                                            </button>
                                                        )}
                                                        {parcel.handover_hold && <p className="mt-1 text-xs font-bold text-amber-800">Awaiting supervised recovery</p>}
                                                        {parcel.handover_issue_url && <Link href={parcel.handover_issue_url} className="mt-1 inline-block text-xs font-bold text-ink-900 underline underline-offset-4 hover:text-zinc-700">Review handover</Link>}
                                                    </td>
                                                    <td className="px-5 py-3.5 capitalize text-zinc-600">{parcel.confirmed_lost ? 'Confirmed lost' : words(parcel.status)}</td>
                                                    <td className="px-5 py-3.5 text-zinc-600">
                                                        {parcel.confirmed_lost ? 'Accounted as lost · no receipt' : parcel.received_at
                                                            ? words(parcel.receipt_condition ?? 'received') + ' · ' + date(parcel.received_at)
                                                            : parcel.corrective_receipt
                                                              ? 'Corrective receipt · ' + date(parcel.corrective_receipt.received_at)
                                                              : 'Awaiting receipt'}
                                                    </td>
                                                </tr>
                                            ))}
                                            {!selected.parcels.length && (
                                                <tr>
                                                    <td colSpan={3} className="px-5 py-8 text-center text-zinc-400 font-medium">
                                                        {selected.direction === 'buyer_return'
                                                            ? 'No return parcel has been loaded. Scan its separate return barcode before sealing this draft.'
                                                            : 'No original outbound parcels were recorded. Any unlisted corrective receipts are shown separately.'}
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                {hasCorrections && (
                                    <section aria-label="Corrective receipt evidence" className="rounded-xl border border-zinc-200/90 p-5 shadow-2xs">
                                        <h3 className="text-xs sm:text-sm font-bold text-ink-900">Corrective receipt evidence</h3>
                                        <ul className="mt-3.5 space-y-3">
                                            {selected.correctiveReceipts?.map(receipt => (
                                                <li key={receipt.reference} className="border-b border-zinc-100 pb-3">
                                                    <p className="break-all text-xs tabular-nums font-bold text-ink-900">{receipt.tracking_number}</p>
                                                    <p className="mt-1 text-xs text-zinc-700">
                                                        {receipt.original_member_id === null
                                                            ? 'Unlisted receipt — original expected count unchanged'
                                                            : 'Receipt for an original expected parcel'}
                                                    </p>
                                                    <p className="mt-1 text-xs text-zinc-500">
                                                        {receipt.received_by} · {date(receipt.received_at)} · Manila time
                                                    </p>
                                                    <p className="mt-1 text-xs text-zinc-500">
                                                        Before this correction: {receipt.original_received_count} standard receipts / {receipt.original_expected_count} originally expected
                                                    </p>
                                                    <p className="mt-1 break-all text-xs tabular-nums text-zinc-400">{receipt.reference}</p>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                <details className="rounded-xl border border-zinc-200/90 bg-white overflow-hidden">
                                    <summary className="cursor-pointer bg-zinc-50/40 px-5 py-3.5 text-xs sm:text-sm font-bold text-ink-900">
                                        Transfer history ({selected.events.length})
                                    </summary>
                                    <ol className="border-t border-zinc-100 p-5 space-y-3.5">
                                        {selected.events.map(event => (
                                            <li key={event.id} className="border-l-2 border-zinc-200 pl-3.5">
                                                <p className="text-xs sm:text-sm font-bold capitalize text-ink-900">{words(event.type)} · {event.actor}</p>
                                                <p className="mt-0.5 break-words text-xs text-zinc-500">{date(event.created_at)} · {event.reference}</p>
                                                {event.barcode && <p className="mt-1 break-all text-xs tabular-nums font-bold text-zinc-700">Submitted code: {event.barcode}</p>}
                                                {event.reason && <p className="mt-1 whitespace-pre-wrap text-xs text-zinc-700">{event.reason}</p>}
                                            </li>
                                        ))}
                                    </ol>
                                </details>
                            </div>
                        </section>
                    ) : (
                        <section className="rounded-xl border border-zinc-200/90 bg-white p-6 shadow-xs">
                            <HubEmpty title="Choose a recorded transfer" icon={Truck} />
                        </section>
                    )}
                </div>
            </div>
        </DashboardLayout>
    );
}
