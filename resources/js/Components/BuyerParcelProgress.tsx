import { useState } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { Check, ChevronDown, ClipboardCheck, Package, PackageCheck, Star, Truck } from 'lucide-react';
import { OrderTracking } from '@/types';
import { buyerJourneyEntries, buyerJourneyException, buyerMilestones, originalBuyerJourney,
    type BuyerJourneyEntry, type BuyerOrderNotice, type BuyerProgressOrder } from '@/utils/buyerParcelProgress';
import { trackingDate } from '@/utils/orderTracking';
import useNotificationAction from '@/hooks/useNotificationAction';
import { Notice } from '@/Components/ui';

const icons = { placed: Package, packing: ClipboardCheck, shipped: Truck, received: PackageCheck, review: Star };

export default function BuyerParcelProgress({ tracking, order, notices = [], onReview, reviewDisabled = false }: {
    tracking: OrderTracking;
    order?: BuyerProgressOrder;
    notices?: BuyerOrderNotice[];
    onReview?: () => void;
    reviewDisabled?: boolean;
}) {
    const milestones = buyerMilestones(tracking, order);
    const history = originalBuyerJourney(tracking);
    const entries = buyerJourneyEntries(tracking, notices);
    const last = history.at(-1);
    const unread = new Set(notices.filter(notice => !notice.read_at).map(notice => notice.id)).size;
    const exception = buyerJourneyException(tracking);
    const { reading, error, markRead } = useNotificationAction();
    const [markingAll, setMarkingAll] = useState(false);
    const [markAllError, setMarkAllError] = useState('');
    const unreadIds = Array.from(new Set(notices.filter(notice => !notice.read_at).map(notice => notice.id)));
    const handleMarkAllRead = async (event: React.MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        if (markingAll || unreadIds.length === 0) return;
        setMarkingAll(true);
        setMarkAllError('');
        try {
            for (let i = 0; i < unreadIds.length; i += 6) {
                const chunk = unreadIds.slice(i, i + 6);
                await axios.patch('/notifications/read-displayed', { ids: chunk });
            }
            router.reload({ only: ['orderNotices', 'unreadNotificationsCount'] });
        } catch {
            setMarkAllError('Could not mark all updates as read. Please try again.');
        } finally {
            setMarkingAll(false);
        }
    };
    const displayCustodian = tracking.custodian === 'Parcel holder not recorded'
        && ['placed', 'confirmed', 'preparing', 'ready_for_pickup'].includes(tracking.commercial_status)
        ? 'Awaiting seller handover'
        : tracking.custodian;
    const earlierCount = Math.max(0, entries.length - 5);
    const renderEntry = (event: BuyerJourneyEntry, index: number) => <li key={event.key} data-journey-entry={event.key} className="relative flex gap-3 pb-5 last:pb-0">
        {index < entries.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-3 w-px bg-line-200" />}
        <span aria-hidden="true" className={`relative mt-1.5 h-3 w-3 shrink-0 rounded-full ${event.checkpoint && event.checkpoint.id === last?.id
            ? 'bg-brand-500 ring-4 ring-brand-50' : 'bg-brand-200'}`} />
        <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1"><p className="break-words text-sm font-medium text-ink-900">{event.label}</p><time dateTime={event.created_at ?? undefined} className="text-xs tabular-nums text-ink-500">{trackingDate(event.created_at)}</time></div>
            {event.location && <p className="mt-0.5 break-words text-[13px] text-ink-600">{event.location}</p>}
            {!event.checkpoint && event.notices[0]?.data.body && <p className="mt-0.5 break-words text-[13px] leading-relaxed text-ink-600">{event.notices[0].data.body}</p>}
            {event.notices.filter(notice => !notice.read_at).map(notice => <button key={notice.id} type="button" disabled={reading !== null} onClick={() => markRead(notice.id)}
                aria-label={`Mark "${notice.data.title}" as read`} className="mt-1 min-h-10 rounded-control px-1 text-xs font-medium text-ink-900 underline decoration-line-300 underline-offset-4 hover:decoration-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50">{reading === notice.id ? 'Saving…' : 'Mark read'}</button>)}
        </div>
    </li>;

    return <div className="space-y-5">
        {tracking.notice && <Notice tone="warning" role="status">{tracking.notice}</Notice>}
        {tracking.dispatch_delay_label && (
            <Notice tone="warning" role="status">
                {tracking.dispatch_delay_label} — Priority rider dispatch is underway.
            </Notice>
        )}
        {tracking.eta && (
            <div className="space-y-1.5">
                <p className="text-[13px] text-ink-600">Estimated arrival <span className={`ml-1 inline-flex rounded-chip px-1.5 py-0.5 text-xs font-medium ${['paused', 'delayed'].includes(tracking.eta.eta_status) ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'}`}>{tracking.eta.status_label}</span></p>
                <p className="text-2xl font-bold leading-8 text-ink-900">{tracking.eta.label}</p>
                {tracking.eta.pause_notice && <p className="text-[13px] font-medium text-warning">{tracking.eta.pause_notice}</p>}
                {tracking.eta.delay_notice && <p className="text-[13px] text-ink-600">{tracking.eta.delay_notice}</p>}
            </div>
        )}
        {exception && <Notice tone="warning" role="status">{exception}. {tracking.next_step}</Notice>}
        <ol aria-label="Order milestones" className="grid grid-cols-5 gap-0 py-2">
            {milestones.map((step, index) => {
                const Icon = icons[step.key];
                const content = <>
                    <span aria-hidden="true" className={`relative z-10 mx-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 sm:h-11 sm:w-11 ${step.current
                        ? 'border-brand-500 bg-white text-brand-600 ring-4 ring-brand-50'
                        : step.complete ? 'border-brand-500 bg-brand-500 text-white'
                            : 'border-line-300 bg-white text-ink-400'}`}>
                        {step.complete ? <Check className="h-4 w-4 sm:h-5 sm:w-5" /> : <Icon className="h-4 w-4 sm:h-5 sm:w-5" />}
                    </span>
                    <span className={`mt-3 block break-normal text-[11px] leading-tight sm:text-sm sm:leading-relaxed ${step.current ? 'font-semibold text-brand-600' : step.complete ? 'font-medium text-ink-900' : 'font-medium text-ink-500'}`}>{step.label}</span>
                    {step.current ? <span className="mt-0.5 block text-xs font-medium text-brand-600">{step.key === 'review' ? onReview ? 'Your turn' : 'Awaiting review' : 'Current'}</span>
                        : step.missing ? <span className="mt-0.5 block text-xs text-ink-500">Not recorded</span>
                            : <span className="sr-only">{step.complete ? 'Completed' : 'Upcoming'}</span>}
                </>;
                return <li key={step.key} aria-current={step.current ? 'step' : undefined} data-milestone={step.key} data-recorded={step.recorded}
                    className="relative min-w-0 px-0.5 text-center sm:px-2">
                    {index < milestones.length - 1 && <span aria-hidden="true" className={`absolute left-[calc(50%_+_1.125rem)] top-[17px] h-0.5 w-[calc(100%_-_2.25rem)] sm:left-[calc(50%_+_1.375rem)] sm:top-[21px] sm:w-[calc(100%_-_2.75rem)] ${step.complete && milestones[index + 1].recorded ? 'bg-brand-500' : 'bg-line-200'}`} />}
                    {step.key === 'review' && onReview && step.current
                        ? <button type="button" onClick={onReview} disabled={reviewDisabled} className="w-full rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500 disabled:opacity-50"><span className="sr-only">Write a product review. </span>{content}</button>
                        : <div>{content}</div>}
                </li>;
            })}
        </ol>
        <details open className="group/journey border-t border-line-200 pt-1">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 rounded-control py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 [&::-webkit-details-marker]:hidden">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-600">
                        <span>Journey checkpoints ({entries.length})</span>
                        {unread > 0 && <span className="rounded-chip bg-brand-50 px-1.5 py-0.5 text-xs font-medium text-brand-600">{unread} unread</span>}
                        {unread > 0 && (
                            <button
                                type="button"
                                disabled={markingAll}
                                onClick={handleMarkAllRead}
                                className="rounded-control px-1.5 py-0.5 text-xs font-medium text-ink-900 underline decoration-line-300 underline-offset-4 hover:decoration-ink-900 disabled:opacity-50"
                            >
                                {markingAll ? 'Marking…' : 'Mark all read'}
                            </button>
                        )}
                    </div>
                    <p className="mt-0.5 break-words text-base font-semibold text-ink-900">{tracking.stage_label || last?.label || tracking.status_label}</p>
                    {last && <p className="mt-0.5 break-words text-[13px] leading-relaxed text-ink-600">{last.location || 'Location not recorded'} · {trackingDate(last.created_at)}</p>}
                </div>
                <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-500 transition-transform group-open/journey:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="space-y-5 pb-2 pt-3">
                <dl className="grid gap-3 rounded-control bg-surface-100 p-4 text-[13px] text-ink-600 sm:grid-cols-2">
                    <div><dt>Recorded parcel holder</dt><dd className="mt-0.5 break-words font-medium text-ink-900">{displayCustodian}</dd>{tracking.custody_recorded_at && <dd className="mt-1">Holder record: {trackingDate(tracking.custody_recorded_at)}</dd>}</div>
                    <div><dt>Last checked</dt><dd className="mt-1">{trackingDate(tracking.observed_at)} · Philippine time</dd></div>
                </dl>
                {tracking.failure && <div className="space-y-1 rounded-control bg-warning-soft p-4 text-sm text-warning"><p>Recorded attempt {tracking.failure.attempt_number}: {tracking.failure.reason}</p><p className="text-xs">Attempt: {trackingDate(tracking.failure.attempted_at)}</p>{tracking.failure.retry_at && <p className="font-semibold">Approved retry: {trackingDate(tracking.failure.retry_at)} · Philippine time</p>}</div>}
                {(error || markAllError) && <p role="alert" className="text-[13px] text-brand-700">{error || markAllError}</p>}
                {earlierCount > 0 && <details className="group/earlier">
                    <summary className="mb-4 flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-control text-[13px] font-medium text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 [&::-webkit-details-marker]:hidden">
                        <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open/earlier:rotate-180 motion-reduce:transition-none" />
                        <span className="group-open/earlier:hidden">See more</span><span className="hidden group-open/earlier:inline">See less</span>
                        <span className="font-normal text-ink-500">({earlierCount} earlier {earlierCount === 1 ? 'update' : 'updates'})</span>
                    </summary>
                    <ol aria-label="Earlier parcel journey and order updates" className="pb-5">{entries.slice(0, earlierCount).map(renderEntry)}</ol>
                </details>}
                {entries.length === 0 ? <p className="py-5 text-sm text-ink-600">No journey checkpoints or order updates are recorded yet.</p> : <ol aria-label="Original parcel journey and order updates" start={earlierCount + 1}>
                    {entries.slice(earlierCount).map((event, index) => renderEntry(event, earlierCount + index))}
                </ol>}
            </div>
        </details>
    </div>;
}
