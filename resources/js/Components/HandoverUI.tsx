import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { type PropsWithChildren } from 'react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import CourierLayout from '@/Layouts/CourierLayout';
import { CourierFieldError, courierButton, courierInput, courierPrimary } from '@/Components/CourierUI';
import { PageProps } from '@/types';
import { type CourierScope } from '@/utils/courier';

export { CourierFieldError as IssueError };
export const issueButton = `${courierButton} !border-slate-300`;
export const issuePrimary = courierPrimary;
export const issueInput = `${courierInput} !border-slate-400`;
export const issueSurface = 'rounded border border-slate-300 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] sm:p-6';

export interface IssueSummary {
    id: number; reference: string; state: 'pending_review' | 'needs_recovery' | 'dismissed' | 'recovered'; kind: 'missed_ready' | 'missed_scan';
    tracking_number: string; order_number: string; reporter_name: string; created_at: string;
}
export interface ParcelSnapshot {
    delivery_status: string; order_status: string; custody_label: string; checkpoint_reference: string | null;
}
export interface IssueDetail extends IssueSummary {
    version: number; reported_holder: string; reported_location: string; notes: string;
    original: ParcelSnapshot; current: ParcelSnapshot; source_token: string; can_review: boolean; evidence_url: string;
    recovery: RecoveryDetail;
    hub_recovery?: HubRecoveryDetail;
    events: Array<{ id: number; type: keyof typeof issueEvent; actor_name: string; actor_role: string; notes: string; created_at: string; parcel_snapshot: ParcelSnapshot }>;
}

export type HubRecoveryMode = 'hub_intake' | 'hub_manifest' | 'hub_failed_return' | 'hub_existing';
export interface RecoveryGrant {
    id: number; reference: string; holder_name: string; holder_id: number;
    hub: { id: number; name: string; address: string }; expires_at: string; mode: 'pickup' | 'departure' | HubRecoveryMode;
    acknowledged: boolean; closed: boolean; blocker: string | null;
    can_acknowledge: boolean; can_receive: boolean; can_withdraw: boolean;
    expected_version: number; source_token: string; order_number: string; tracking_number: string;
    withdraw_source_token?: string; manifest_reference?: string | null;
    linked_recovery_reference?: string | null; continuation_url?: string | null;
}
export interface HubRecoveryDetail {
    options: Array<{ key: string; mode: HubRecoveryMode; reference_id: number | null; label: string; source_token: string;
        holder_options: Array<{ id: number; name: string; status: string }> }>;
    grant: RecoveryGrant | null;
}
export interface RecoveryDetail {
    held: boolean; source_token: string; mode: 'pickup' | 'departure' | null;
    fulfillment_required: boolean; can_confirm_fulfillment: boolean; can_authorize: boolean;
    holder_options: Array<{ id: number; name: string; status: string }>; grant: RecoveryGrant | null;
}

export const issueKind = { missed_ready: 'Readiness step missed', missed_scan: 'Handover scan missed' };
export const issueState = { pending_review: 'Awaiting review', needs_recovery: 'Needs recovery', dismissed: 'Dismissed', recovered: 'Recovered' };
export const issueEvent = { reported: 'Report submitted', confirmed: 'Concern confirmed', dismissed: 'Report dismissed',
    fulfillment_confirmed: 'Seller fulfillment confirmed now', recovery_authorized: 'Recovery authorized',
    holder_acknowledged: 'Holder confirmed current possession', recovery_received: 'Actual hub receipt recorded', recovery_withdrawn: 'Authorization withdrawn',
    linked_recovery_progress: 'Original physical recovery continued' };
export const issueDate = (date: string) => new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }).format(new Date(date));
const stage = (value: string) => value.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());

export function IssueFrame({ children, title, isOnline = false, scope }: PropsWithChildren<{ title: string; isOnline?: boolean; scope?: CourierScope }>) {
    const { auth } = usePage<PageProps>().props;
    const content = <><Head title={title} />{children}</>;
    if (auth.user?.role === 'courier') return <CourierLayout title={title} isOnline={isOnline} scope={scope} pageLabel="Handover issues">{content}</CourierLayout>;
    return <DashboardLayout title={title}>{content}</DashboardLayout>;
}

export function IssueBadge({ state }: { state: IssueSummary['state'] }) {
    return <span className={`inline-flex rounded-[8px] border px-3 py-1.5 text-xs font-semibold ${state === 'recovered' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : state === 'dismissed' ? 'border-slate-300 bg-slate-50 text-slate-700' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>{issueState[state]}</span>;
}

export function IssueNotice() {
    return <div className="flex gap-2.5 rounded-control bg-warning-soft px-3.5 py-2.5 text-[13px] leading-5 text-ink-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><div><p className="inline">Reporting or reviewing an issue does not record a parcel handover. </p><details className="inline [&[open]>summary]:hidden"><summary className="inline cursor-pointer font-medium text-ink-900 underline decoration-line-300 underline-offset-4">More</summary><span> Do not repeat a physical transfer just to recreate a missing scan. Your company must verify what happened before arranging recovery.</span></details></div></div>;
}

export function RecordedParcel({ snapshot, title }: { snapshot: ParcelSnapshot; title: string }) {
    return <section className={issueSurface}><h2 className="font-bold">{title}</h2><dl className="mt-4 space-y-3 text-sm"><div><dt className="text-slate-500">Recorded custody</dt><dd className="mt-1 font-semibold">{snapshot.custody_label}</dd></div><div><dt className="text-slate-500">Parcel stage</dt><dd className="mt-1">{stage(snapshot.delivery_status)}</dd></div><div><dt className="text-slate-500">Order stage</dt><dd className="mt-1">{stage(snapshot.order_status)}</dd></div><div><dt className="text-slate-500">Original custody record</dt><dd className="mt-1 break-words">{snapshot.checkpoint_reference ?? 'No custody scan recorded'}</dd></div></dl></section>;
}

export function IssueBack() {
    return <Link href="/handover-issues" className={issueButton}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Handover issues</Link>;
}
