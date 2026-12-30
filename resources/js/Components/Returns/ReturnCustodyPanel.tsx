import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useForm, usePage } from '@inertiajs/react';
import { Check, Copy, MapPin, PackageCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import Barcode from '@/Components/Barcode';
import useRequestError from '@/hooks/useCourierRequestError';
import type { PageProps } from '@/types';
import { HubNextStep, HubRoute, hubButton } from '@/Components/Logistics/Workspace';
import WaybillCamera from '@/Components/WaybillCamera';
import { emptyHandling, HandlingSummary, type Handling } from '@/Components/Logistics/CargoHandling';

export interface ReturnCustody {
    barcode: string | null; status: string; position: number; weight_grams: number | null;
    custody: { kind: string }; current_hub_name: string | null; manifest_reference: string | null; manifest_url: string | null;
    manifest_pending?: boolean;
    recovery?: { reference: string; state: string; active_route: boolean; url: string | null } | null;
    handling?: Handling | null;
    hubs: Array<{ id: number; name: string; code: string; address: string; operating_hours: string | null }>;
    actions: Array<{ action: string; hub_id: number | null; label: string }>;
    can_dropoff?: boolean;
    loss_hold?: string | null;
}
/** The return's own code, shown once: barcode and QR side by side with a copy button and one short hint. */
function ReturnCode({ code }: { code: string }) {
    const [copied, setCopied] = useState(false);
    const copy = () => { void navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); };
    return <div className="rounded-card border border-line-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
                <p className="text-xs font-medium text-ink-600">Return code</p>
                <p className="mt-1 break-all font-mono text-base font-semibold text-ink-900">{code}</p>
            </div>
            <button type="button" onClick={copy} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control border border-line-300 px-2.5 text-[13px] font-semibold text-ink-700 hover:bg-surface-100" aria-label="Copy return code">
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}
            </button>
        </div>
        <div className="mt-3 flex items-center gap-4">
            <div className="min-w-0 flex-1"><Barcode value={code} height={44} width={1.3} margin={4} background="#ffffff" className="h-auto max-w-full" /></div>
            <QRCodeSVG value={code} size={72} level="M" marginSize={2} className="shrink-0" title={`Return ${code}`} />
        </div>
        <p className="mt-3 text-xs text-ink-600">Show this code with the returned items. The original delivery waybill cannot record this return.</p>
    </div>;
}

const input = 'mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#E00D42] focus:ring-[#E00D42]';

export default function ReturnCustodyPanel({ custody, caseId, version }: { custody: ReturnCustody; caseId: number; version: number }) {
    const logistics = usePage<PageProps>().props.auth.user?.role === 'logistics';
    const form = useForm({ action: '', barcode: '', hub_id: null as number | null, expected_version: version, request_token: crypto.randomUUID(),
        reason: '', weight_kg: '', condition: '', photo: null as File | null, handling: emptyHandling() });
    const pending = useRef(false);
    const [failure, setFailure] = useState('');
    useRequestError(pending, useCallback(message => setFailure(message), []));
    useEffect(() => { form.setData({ action: '', barcode: '', hub_id: null, expected_version: version, request_token: crypto.randomUUID(), reason: '', weight_kg: '', condition: '', photo: null, handling: emptyHandling() }); form.clearErrors(); }, [caseId, version]);
    const selected = custody.actions.find(option => option.action === form.data.action);
    const needsPhoto = ['intake', 'seller-receive'].includes(form.data.action);
    const submit = (event: FormEvent) => {
        event.preventDefault(); if (pending.current || form.processing || !selected) return;
        if (selected.action !== 'prepare-label' && form.data.barcode.trim().toUpperCase() !== custody.barcode) {
            form.setError('barcode', 'Scan this case’s separate return barcode. The original delivery waybill cannot record this return.'); return;
        }
        if (needsPhoto && (!form.data.photo || form.data.photo.size > 5242880 || !['image/jpeg', 'image/png', 'image/webp'].includes(form.data.photo.type))) {
            form.setError('photo', 'Choose a real JPG, PNG or WebP photo up to 5 MB.'); return;
        }
        pending.current = true; setFailure('');
        form.transform(data => ({ action: selected.action, expected_version: version, request_token: data.request_token,
            reason: data.reason, ...(selected.action !== 'prepare-label' ? { barcode: data.barcode.trim().toUpperCase() } : {}),
            ...(selected.hub_id ? { hub_id: selected.hub_id } : {}), ...(selected.action === 'intake' ? { weight_kg: data.weight_kg } : {}),
            ...(selected.action === 'measure' ? { handling: data.handling } : {}),
            ...(needsPhoto ? { condition: data.condition, photo: data.photo } : {}) }));
        form.post(`/buyer-returns/${caseId}/custody`, { forceFormData: needsPhoto, preserveScroll: true, onFinish: () => { pending.current = false; } });
    };
    const buyerHolding = custody.custody.kind === 'buyer';
    const nextHub = custody.hubs[custody.position + 1];
    const currentHubName = custody.hubs[custody.position]?.name ?? custody.current_hub_name ?? 'the sending hub';
    const needsSellerStaging = !nextHub && custody.status === 'at_hub';
    const pendingTransfer = Boolean(custody.manifest_pending && custody.manifest_url);
    const holderText = buyerHolding ? (custody.can_dropoff ? 'Bring the approved items to the original destination Bayan Hub before your drop-off deadline.' : 'No current drop-off authority is available. Review the saved decision and deadlines before bringing a parcel.')
        : custody.custody.kind === 'seller' ? 'The seller recorded physical receipt. Repayment still needs its separate financial review.'
            : custody.custody.kind === 'manifest' ? `Travelling on ${custody.manifest_reference ?? 'the recorded transfer'}. The next hub must scan its actual receipt.`
                : `Recorded at ${custody.current_hub_name ?? 'the assigned hub'}. Continue only the next actual handover.`;
    return <section className="rounded-2xl border border-slate-300 bg-white p-5 sm:p-6" aria-label="Actual return custody">
        <div className="flex items-center gap-2"><PackageCheck className="h-5 w-5 text-[#E00D42]" aria-hidden="true" /><h2 className="text-lg font-bold text-slate-900">{logistics ? 'Return handover' : 'Return parcel'}</h2></div>
        {/* What is happening now comes first, then the code, then the route. */}
        <p className={`mt-3 text-sm leading-6 ${logistics ? 'text-slate-700' : 'rounded-control bg-surface-100 px-3 py-2 text-ink-900'}`}>{holderText}</p>
        {custody.loss_hold && <div role="status" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">{custody.loss_hold}</div>}
        {custody.recovery && <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50/50 p-4"><p className="text-sm font-semibold text-[#9F1239]">Route recovery · {custody.recovery.state.replaceAll('_', ' ')}</p><p className="mt-1 text-xs leading-5 text-slate-600">{custody.recovery.active_route ? 'The authorized recovery path is shown below. The original return route resumes at its expected hub.' : ['observed', 'authorized'].includes(custody.recovery.state) ? 'An unexpected-hub observation is under review. Physical custody has not changed.' : 'The retained recovery history is available with this return.'}</p>{custody.recovery.url && <Link className={`${hubButton} mt-3`} href={custody.recovery.url}>Open route recovery</Link>}</div>}
        {logistics && custody.handling && <div className="mt-3 rounded-lg bg-rose-50 p-3"><HandlingSummary value={custody.handling} /></div>}
        {logistics && !custody.loss_hold && custody.custody.kind === 'hub' && custody.hubs.length > 0 && <div className="mt-4"><HubNextStep title={nextHub ? `Next hub: ${nextHub.name}` : needsSellerStaging ? 'Next: stage for seller collection' : 'Next: seller records receipt'} action={nextHub && <Link href={pendingTransfer ? custody.manifest_url! : route('hub.manifests.index')} className={hubButton}>{pendingTransfer ? 'Continue transfer' : 'Open transfers'}</Link>}>
            {nextHub ? (pendingTransfer ? `${custody.manifest_reference ?? 'The original transfer'} is already prepared. ${currentHubName}’s sending handler records the actual outbound scan and departure on that manifest.`
                : `${currentHubName}’s sending handler prepares the next leg in Manifests. Choose Buyer item return and scan this separate return barcode.`) : needsSellerStaging
                ? `${currentHubName}’s handler stages the returned parcel for seller collection using its separate return barcode.`
                : `The seller receives the returned items at ${currentHubName} and records the separate barcode, condition and handover photo. Repayment keeps its own review.`}
        </HubNextStep></div>}
        {logistics && !custody.loss_hold && custody.custody.kind === 'manifest' && nextHub && <div className="mt-4"><HubNextStep title={`Next: receipt at ${nextHub.name}`} action={custody.manifest_url && <Link href={custody.manifest_url} className={hubButton}>Open arrival manifest</Link>}>
            {nextHub.name}’s receiving handler checks the separate return barcode and actual parcel condition, then records its receipt on the original manifest.
        </HubNextStep></div>}
        {logistics && custody.hubs.length > 0 && <div className="mt-5"><HubRoute stops={custody.hubs} currentHubId={custody.custody.kind === 'hub' ? custody.hubs[custody.position]?.id : null} label={custody.recovery?.active_route ? 'Authorized recovery route' : 'Saved return route'} /></div>}
        {custody.barcode && logistics && <details className="mt-4 rounded-card border border-line-200 p-3"><summary className="cursor-pointer text-sm font-semibold text-ink-700">Barcode and QR for this return</summary><div className="mt-3 max-w-md"><ReturnCode code={custody.barcode} /></div></details>}
        {custody.barcode && !logistics && <div className="mt-4 max-w-md"><ReturnCode code={custody.barcode} /></div>}
        {logistics && custody.weight_grams !== null && <p className="mt-2 text-xs text-ink-600">Accepted return weight: {(custody.weight_grams / 1000).toFixed(3)} kg</p>}
        {!logistics && custody.hubs.length > 0 && <><p className="mt-5 text-xs font-medium uppercase tracking-wide text-ink-600">Return route</p><ol className="mt-3 ml-2 border-l border-slate-300 pl-5">{custody.hubs.map((hub, index) => <li key={`${index}-${hub.id}`} className="relative pb-4 last:pb-0"><span className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white ring-1 ring-slate-300 ${!buyerHolding && index <= custody.position ? 'bg-[#E00D42]' : 'bg-slate-300'}`} aria-hidden="true" /><p className="text-sm font-semibold text-slate-900">{hub.name}</p><p className="mt-1 text-xs text-slate-500">{hub.code}{!buyerHolding && index === custody.position && custody.custody.kind === 'hub' ? ' · Current holder' : ''}{index === 0 && custody.weight_grams !== null ? ` · Accepted return weight: ${(custody.weight_grams / 1000).toFixed(3)} kg` : ''}</p>{buyerHolding && index === 0 && <p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-slate-600"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{hub.address}{hub.operating_hours ? ` · ${hub.operating_hours}` : ''}</p>}</li>)}</ol></>}
        {custody.manifest_url && <Link href={custody.manifest_url} className="mt-4 inline-flex rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-[#C20836]">Open actual manifest</Link>}
        {custody.actions.length > 0 && <form onSubmit={submit} className="mt-6 space-y-4 border-t border-slate-300 pt-5" aria-busy={form.processing || undefined}>
            {logistics ? <fieldset disabled={form.processing} className="space-y-2"><legend className="mb-2 text-sm font-semibold text-slate-700">Actual handover</legend>{custody.actions.map(option => <label key={`${option.action}-${option.hub_id}`} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${option.action === form.data.action ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200'}`}><input type="radio" required name="return-handover" checked={option.action === form.data.action} onChange={() => form.setData({ ...form.data, action: option.action, hub_id: option.hub_id, condition: '', photo: null })} className="mt-0.5 border-slate-300 text-[#E00D42] focus:ring-[#E00D42]" /><span className="text-sm font-semibold text-slate-800">{option.label}</span></label>)}</fieldset> : <label className="block text-sm font-semibold text-slate-700">Actual handover<select required disabled={form.processing} className={`${input} pr-8`} value={form.data.action} onChange={event => { const item = custody.actions.find(item => item.action === event.target.value); form.setData({ ...form.data, action: event.target.value, hub_id: item?.hub_id ?? null, condition: '', photo: null }); }}><option value="">Choose the recorded step</option>{custody.actions.map(option => <option key={`${option.action}-${option.hub_id}`} value={option.action}>{option.label}</option>)}</select></label>}
            {logistics && selected && selected.action !== 'prepare-label' && <WaybillCamera disabled={form.processing} onScan={barcode => form.setData('barcode', barcode)} instruction="Scan the separate return barcode. Confirm the actual handover using the checks below." />}
            {selected && selected.action !== 'prepare-label' && <label className="block text-sm font-semibold text-slate-700">Scan the separate return barcode<input required maxLength={40} disabled={form.processing} autoComplete="off" className={input} value={form.data.barcode} onChange={event => form.setData('barcode', event.target.value)} /></label>}
            {selected?.action === 'intake' && <label className="block text-sm font-semibold text-slate-700">Measured weight in kg<input required type="number" min="0.001" max="50000" step="0.001" disabled={form.processing} className={input} value={form.data.weight_kg} onChange={event => form.setData('weight_kg', event.target.value)} /></label>}
            {selected?.action === 'measure' && <fieldset disabled={form.processing} className="rounded-lg border border-rose-200 bg-rose-50/40 p-4">
                <legend className="px-1 text-sm font-semibold text-[#9F1239]">Actual outer package</legend>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([['weight_kg', 'Weight (kg)'], ['length_cm', 'Length (cm)'], ['width_cm', 'Width (cm)'], ['height_cm', 'Height (cm)']] as const).map(([key, label]) =>
                    <label key={key} className="text-xs font-semibold text-slate-700">{label}<input required type="number" inputMode="decimal" min="0.001" max="10000" step="0.001" className={input} value={form.data.handling[key]}
                        onChange={event => form.setData('handling', { ...form.data.handling, [key]: event.target.value })} /></label>)}</div>
                <label className="mt-4 flex items-start gap-2 text-xs text-slate-700"><input required type="checkbox" checked={form.data.handling.confirmed} onChange={event => form.setData('handling', { ...form.data.handling, confirmed: event.target.checked })}
                    className="mt-0.5 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]" />I checked this package’s actual weight and outside dimensions.</label>
            </fieldset>}
            {needsPhoto && <><label className="block text-sm font-semibold text-slate-700">Condition<select required disabled={form.processing} className={`${input} pr-8`} value={form.data.condition} onChange={event => form.setData('condition', event.target.value)}><option value="">Choose actual condition</option>{selected?.action === 'intake' ? <><option value="intact">Package intact</option><option value="damaged">Package damaged</option></> : <><option value="accepted">Received and return condition accepted</option><option value="disputed">Received, condition needs review</option></>}</select></label><label className="block text-sm font-semibold text-slate-700">Photo of the actual handover<input required type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" disabled={form.processing} className={input} onChange={event => form.setData('photo', event.target.files?.[0] ?? null)} /><span className="mt-1 block text-xs font-normal text-slate-500">Real JPG, PNG or WebP, up to 5 MB. Kept with the private handover evidence.</span></label></>}
            <label className="block text-sm font-semibold text-slate-700">Handover details<textarea required minLength={10} maxLength={1000} disabled={form.processing} className={input} rows={3} value={form.data.reason} onChange={event => form.setData('reason', event.target.value)} /><span className="mt-1 block text-xs font-normal text-slate-500">10–1,000 characters describing what was physically checked.</span></label>
            {failure && <p role="alert" className="text-sm text-rose-700">{failure}</p>}{Object.entries(form.errors).map(([key, message]) => <p key={key} role="alert" className="text-sm text-rose-700">{String(message)}</p>)}
            <button type="submit" disabled={form.processing || !selected} className="rounded-xl bg-[#E00D42] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{form.processing ? 'Saving handover…' : selected?.label ?? 'Save actual handover'}</button>
        </form>}
    </section>;
}
