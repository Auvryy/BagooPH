import { useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { Link, router } from '@inertiajs/react';
import { AlertTriangle, ArrowRight, Building2, CheckCircle2, Landmark, Receipt, Search, Wallet } from 'lucide-react';
import { CourierDialog, CourierFieldError } from '@/Components/CourierUI';
import { CashBadge, CashFrame, cashButton, cashDate, cashInput, CashLink, cashMoney, cashPrimary, type CashAccount, type CashMode } from '@/Components/CodCashUI';
import useCourierRequestError from '@/hooks/useCourierRequestError';
import { type CourierScope } from '@/utils/courier';

interface LegacyRecord { delivery_id: number; order_number: string; tracking_number: string; status: string; due_cents: number; has_counter_source: boolean }
interface Props {
    accounts: { data: CashAccount[]; current_page: number; last_page: number; total: number; prev_page_url: string | null; next_page_url: string | null };
    totals: { expected: number; collected: number; rider: number; hub: number; platform: number; reconciled: number; excess: number; differences: number; unverified: number };
    legacy: LegacyRecord[]; filters: { q?: string; stage?: string }; base: string; mode: CashMode; isOnline: boolean; can_reconcile: boolean; requestToken: string; scope?: CourierScope;
}

export default function CodRecords({ accounts, totals, legacy, filters, base, mode, isOnline, can_reconcile, requestToken, scope }: Props) {
    const [search, setSearch] = useState(filters.q ?? '');
    const stage = filters.stage ?? 'all';
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [batchBusy, setBatchBusy] = useState(false);
    const [batchMessage, setBatchMessage] = useState('');
    const [review, setReview] = useState<LegacyRecord | null>(null);
    const [reason, setReason] = useState('');
    const [reference, setReference] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    useCourierRequestError(pending, message => setErrors({ cash: message }));
    const submitReview = (event: FormEvent) => {
        event.preventDefault();
        if (!review || pending.current) return;
        pending.current = true; setBusy(true); setErrors({});
        router.post(`${base}/legacy/${review.delivery_id}`, { expected_status: review.status, request_token: requestToken, evidence_reference: reference, reason }, {
            preserveScroll: true, onSuccess: () => setReview(null), onError: setErrors,
            onFinish: () => { pending.current = false; setBusy(false); },
        });
    };
    const applyFilter = (nextStage: string, nextSearch = search) => {
        const params: Record<string, string> = {};
        if (nextSearch.trim()) params.q = nextSearch.trim();
        if (nextStage && nextStage !== 'all') params.stage = nextStage;
        router.get(base, params, { preserveState: true, preserveScroll: true });
    };
    const isBatchEligible = (account: CashAccount) => (
        Boolean(account.pending?.can_receive) || (can_reconcile && account.status === 'at_platform')
    );
    const eligibleOnPage = accounts.data.filter(isBatchEligible);
    const selectedAccounts = accounts.data.filter(a => selectedIds.includes(a.id) && isBatchEligible(a));
    const toggleSelect = (id: number) => setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    const runBatch = async () => {
        if (!selectedAccounts.length || batchBusy) return;
        setBatchBusy(true);
        setBatchMessage('');
        let ok = 0;
        const failures: string[] = [];
        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        for (const account of selectedAccounts) {
            const action = account.pending?.can_receive ? 'receive' : 'reconcile';
            const payload: Record<string, string | number | boolean> = {
                request_token: crypto.randomUUID(),
                expected_version: account.version,
                evidence_reference: `BATCH-${account.order_number}-${stamp}`,
            };
            if (action === 'receive' && account.pending) {
                payload.offer_reference = account.pending.reference;
                payload.received_amount = (account.pending.amount_cents / 100).toFixed(2);
                payload.receipt_confirmed = true;
            } else {
                payload.reason = `Batch platform reconciliation for ${account.order_number}`;
            }
            try {
                await axios.post(`${base}/${account.id}/${action}`, payload, { headers: { Accept: 'application/json' } });
                ok++;
            } catch (err) {
                failures.push(account.order_number + (axios.isAxiosError(err) && err.response?.data?.message ? `: ${err.response.data.message}` : ''));
            }
        }
        setBatchBusy(false);
        setSelectedIds([]);
        setBatchMessage(failures.length ? `Processed ${ok}/${selectedAccounts.length}. Skipped: ${failures.join('; ')}` : `Processed ${ok} cash record${ok === 1 ? '' : 's'} cleanly.`);
        router.reload({ only: ['accounts', 'totals', 'requestToken'] });
    };
    const metrics = [
        { key: 'all', label: 'Collected', amount: totals.collected, Icon: Receipt, note: 'All recorded buyer payments' },
        { key: 'rider', label: 'With riders', amount: totals.rider, Icon: Wallet, note: 'Cash still accountable' },
        { key: 'hub', label: 'With hubs', amount: totals.hub, Icon: Building2, note: 'Awaiting platform handover' },
        { key: 'platform', label: 'At platform', amount: totals.platform, Icon: Landmark, note: `${cashMoney(totals.reconciled)} reconciled` },
    ];
    return (
        <CashFrame mode={mode} isOnline={isOnline} scope={scope} title="COD cash records">
            <div className="space-y-6 pb-4">
                <section className="overflow-hidden rounded border border-zinc-300 bg-white shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-300 bg-zinc-50/40 px-5 py-3.5">
                        <div>
                            <h2 className="text-sm font-semibold tracking-tight text-ink-900">Every handover has a receipt</h2>
                        </div>
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/90 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 shadow-2xs">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            {accounts.total} cash record{accounts.total === 1 ? '' : 's'}
                        </span>
                    </div>
                    <div className="grid grid-cols-1 divide-y divide-zinc-200/80 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
                        {metrics.map(({ key, label, amount, Icon, note }) => {
                            const active = stage === key && key !== 'all';
                            return (
                                <button
                                    key={label}
                                    type="button"
                                    onClick={() => applyFilter(active ? 'all' : key)}
                                    aria-pressed={active}
                                    className={`p-4 sm:p-5 text-left transition-colors hover:bg-rose-50/40 cursor-pointer ${active ? 'bg-rose-50/70 ring-2 ring-inset ring-[#E00D42]' : ''}`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-semibold text-zinc-500">{label}</p>
                                        <span className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 bg-zinc-50 text-zinc-600">
                                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                        </span>
                                    </div>
                                    <p className="mt-2.5 break-words tabular-nums text-2xl font-bold text-ink-900">{cashMoney(amount)}</p>
                                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">{note}</p>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {(totals.differences > 0 || totals.excess > 0) && (
                    <div className="flex items-start gap-3 rounded-xl border border-amber-200/90 bg-amber-50/80 p-4 text-amber-900 shadow-2xs">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                        <p className="text-xs sm:text-sm leading-relaxed">
                            <strong>{totals.differences} unresolved cash difference{totals.differences === 1 ? '' : 's'}.</strong>
                            {totals.excess > 0 && ` ${cashMoney(totals.excess)} in extra cash stays separately recorded with its holder.`} Open the original receipt to review its evidence.
                        </p>
                    </div>
                )}

                <section className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-xs">
                    <div className="flex flex-col justify-between gap-3 border-b border-zinc-300 bg-zinc-50/40 px-5 py-3.5 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="text-sm font-semibold tracking-tight text-ink-900">Collection and handover queue</h2>
                        </div>
                        <form
                            onSubmit={event => {
                                event.preventDefault();
                                applyFilter(stage, search);
                            }}
                            className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
                        >
                            <label className="sr-only" htmlFor="cash-stage">Filter by cash stage</label>
                            <select
                                id="cash-stage"
                                value={stage}
                                onChange={event => applyFilter(event.target.value, search)}
                                className="min-h-11 rounded-lg border border-zinc-200/90 bg-white px-3 py-2 text-xs font-medium text-ink-900 shadow-2xs focus:border-brand-500 focus:outline-none"
                            >
                                <option value="all">All stages</option>
                                <option value="rider">With riders</option>
                                <option value="hub">With hubs</option>
                                <option value="awaiting_receipt">Awaiting receipt</option>
                                <option value="platform">Ready for review</option>
                                <option value="reconciled">Reconciled</option>
                                <option value="difference">Differences</option>
                            </select>
                            <label className="sr-only" htmlFor="cash-search">Search order or waybill</label>
                            <input
                                id="cash-search"
                                value={search}
                                onChange={event => setSearch(event.target.value)}
                                maxLength={100}
                                placeholder="Search order or waybill"
                                className="min-h-11 w-full rounded-lg border border-zinc-200/90 bg-white px-3 py-2 text-sm text-ink-900 shadow-2xs placeholder:text-zinc-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
                            />
                            <button
                                type="submit"
                                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-brand-500 bg-brand-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-600 cursor-pointer"
                                aria-label="Search cash records"
                            >
                                <Search className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </form>
                    </div>

                    <div className="p-5 space-y-4">
                        {batchMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">{batchMessage}</p>}
                        {eligibleOnPage.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs">
                                <label className="flex items-center gap-2 font-semibold text-zinc-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={eligibleOnPage.every(a => selectedIds.includes(a.id))}
                                        onChange={e => setSelectedIds(e.target.checked ? eligibleOnPage.map(a => a.id) : [])}
                                        className="rounded border-zinc-300 text-[#E00D42] focus:ring-[#E00D42]"
                                    />
                                    Select all eligible ({eligibleOnPage.length})
                                </label>
                                {selectedAccounts.length > 0 && (
                                    <button
                                        type="button"
                                        disabled={batchBusy}
                                        onClick={() => void runBatch()}
                                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#E00D42] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#C20836] disabled:opacity-50"
                                    >
                                        {batchBusy ? 'Processing…' : `Process ${selectedAccounts.length} selected (${cashMoney(selectedAccounts.reduce((s, a) => s + (a.pending?.amount_cents ?? a.expected_cents), 0))})`}
                                    </button>
                                )}
                            </div>
                        )}
                        {accounts.data.length === 0 ? (
                            <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/40 px-5 py-10 text-center">
                                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 shadow-2xs">
                                    <Receipt className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <h3 className="mt-3 text-sm font-semibold text-ink-900">{search ? 'No matching cash records' : 'No collections recorded yet'}</h3>
                                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-zinc-500">
                                    {search ? 'Try another order number or waybill.' : 'Rider and counter collections will appear here after cash is received.'}
                                </p>
                            </div>
                        ) : (
                            <div className="grid gap-4 xl:grid-cols-2">
                                {accounts.data.map(account => (
                                    <article key={account.id} className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs transition-colors hover:border-zinc-300">
                                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 bg-zinc-50/40 px-4 py-3.5">
                                            <div className="flex items-start gap-2.5">
                                                {isBatchEligible(account) && (
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Select ${account.order_number} for batch action`}
                                                        checked={selectedIds.includes(account.id)}
                                                        onChange={() => toggleSelect(account.id)}
                                                        className="mt-0.5 rounded border-zinc-300 text-[#E00D42] focus:ring-[#E00D42]"
                                                    />
                                                )}
                                                <div>
                                                    <h3 className="text-sm font-bold text-ink-900">{account.order_number}</h3>
                                                    <p className="mt-0.5 break-all tabular-nums text-xs text-zinc-500">{account.tracking_number}</p>
                                                </div>
                                            </div>
                                            <CashBadge status={account.status} />
                                        </div>
                                        <div className="space-y-4 p-4">
                                            <div className="flex items-start justify-between gap-4">
                                                <div>
                                                    <p className="text-xs font-semibold text-zinc-500">Original COD due</p>
                                                    <p className="mt-1 tabular-nums text-2xl font-bold tabular-nums text-ink-900">{cashMoney(account.expected_cents)}</p>
                                                </div>
                                                <span className="rounded-md border border-zinc-200/80 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-600">
                                                    {account.source_kind === 'rider_collection' ? 'Doorstep' : account.source_kind === 'counter_collection' ? 'Counter' : 'Older record'}
                                                </span>
                                            </div>
                                            <div className="rounded-lg border border-zinc-200/70 bg-zinc-50/70 p-3 text-sm">
                                                <p className="flex items-center gap-2 text-xs font-semibold text-ink-900">
                                                    <Building2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                                                    {account.hub_name}
                                                </p>
                                                <p className="mt-0.5 text-xs text-zinc-500">{account.company_name}</p>
                                            </div>
                                            <div className="space-y-2 text-sm">
                                                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Recorded cash responsibility</p>
                                                {account.holders.length ? (
                                                    account.holders.map(holder => (
                                                        <div key={`${holder.stage}-${holder.user_id}`} className="flex items-start justify-between gap-3 text-xs">
                                                            <span className="text-zinc-700">
                                                                {holder.name}
                                                                <span className="ml-1 text-zinc-500">· {holder.stage === 'rider' ? 'Rider' : holder.stage === 'hub' ? 'Hub' : 'Platform'}</span>
                                                            </span>
                                                            <strong className="shrink-0 tabular-nums font-bold tabular-nums text-ink-900">{cashMoney(holder.amount_cents)}</strong>
                                                        </div>
                                                    ))
                                                ) : (
                                                    <p className="text-xs text-zinc-500">Collection and cash holder still need evidence.</p>
                                                )}
                                            </div>
                                            {account.pending && (
                                                <p className="rounded-lg border border-rose-200/90 bg-rose-50/80 p-3 text-xs font-medium text-brand-600">
                                                    Awaiting {account.pending.recipient_name}’s receipt of {cashMoney(account.pending.amount_cents)}.
                                                </p>
                                            )}
                                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                                                <p className="text-xs text-zinc-500">{cashDate(account.updated_at)} · Manila time</p>
                                                <CashLink href={`${base}/${account.id}`}>Review cash</CashLink>
                                            </div>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </div>

                    {accounts.last_page > 1 && (
                        <nav aria-label="Cash record pages" className="flex items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50/40 px-5 py-3">
                            <p className="text-xs text-zinc-500">Page {accounts.current_page} of {accounts.last_page}</p>
                            <div className="flex gap-2">
                                {accounts.prev_page_url && <Link href={accounts.prev_page_url} className={cashButton} preserveScroll>Previous</Link>}
                                {accounts.next_page_url && (
                                    <Link href={accounts.next_page_url} className={cashButton} preserveScroll>
                                        Next<ArrowRight className="h-4 w-4" aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                        </nav>
                    )}
                </section>

                {legacy.length > 0 && (
                    <section className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
                        <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-200 bg-amber-50 text-amber-700">
                                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div>
                                <h2 className="text-sm font-semibold text-ink-900">Older records need cash evidence</h2>
                                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-zinc-500">
                                    A paid or delivered label cannot prove who collected or received cash. Review an original counter receipt where available, or record an unresolved evidence review.
                                </p>
                            </div>
                        </div>
                        <ul className="mt-4 divide-y divide-zinc-100">
                            {legacy.map(record => (
                                <li key={record.delivery_id} className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
                                    <div>
                                        <p className="text-sm font-semibold text-ink-900">{record.order_number} · <span className="tabular-nums">{cashMoney(record.due_cents)}</span></p>
                                        <p className="mt-0.5 text-xs text-zinc-500">{record.has_counter_source ? 'Original counter source available for verification' : 'Collection has no verified source'}</p>
                                    </div>
                                    <button
                                        className={cashButton}
                                        onClick={() => { setReview(record); setReason(''); setReference(''); setErrors({}); }}
                                    >
                                        Review evidence<ArrowRight className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>

            <CourierDialog open={review !== null} title="Review older cash evidence" onClose={() => { if (!busy) setReview(null); }} busy={busy}>
                <form onSubmit={submitReview} className="space-y-4">
                    <p className="text-sm leading-relaxed text-zinc-600">
                        {review?.order_number}. Verified original counter cash keeps its recorded collector and time. Missing collection evidence leaves the cash unverified.
                    </p>
                    <label className="block text-sm font-semibold text-ink-900" htmlFor="legacy-reference">
                        Evidence reference
                        <input id="legacy-reference" required maxLength={120} value={reference} onChange={event => setReference(event.target.value)} className={cashInput} />
                        <CourierFieldError message={errors.evidence_reference} />
                    </label>
                    <label className="block text-sm font-semibold text-ink-900" htmlFor="legacy-reason">
                        What did you verify?
                        <textarea id="legacy-reason" required minLength={10} maxLength={1000} rows={3} value={reason} onChange={event => setReason(event.target.value)} className={cashInput} />
                        <CourierFieldError message={errors.reason} />
                    </label>
                    <CourierFieldError message={errors.cash} />
                    <div className="flex justify-end gap-2">
                        <button type="button" disabled={busy} className={cashButton} onClick={() => setReview(null)}>Cancel</button>
                        <button type="submit" disabled={busy} className={cashPrimary}>{busy ? 'Saving…' : 'Save evidence review'}</button>
                    </div>
                </form>
            </CourierDialog>
        </CashFrame>
    );
}
