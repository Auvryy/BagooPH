import React, { useEffect, useMemo, useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import DashboardLayout from '@/Layouts/DashboardLayout';
import ShopReviewHistory, { ShopDecision } from '@/Components/ShopReviewHistory';
import BulkDecisionResults, { BulkDecisionSummary } from '@/Components/BulkDecisionResults';
import { Shop } from '@/types';

interface ReviewShop extends Shop {
    review_token: string;
    review_issues: string[];
    documents: Record<string, string | null>;
    decision_history: ShopDecision[];
    owner_birthday: string | null;
    owner_age: number | null;
}
interface Props {
    shops: { data: ReviewShop[]; links: { url: string | null; label: string; active: boolean }[]; total: number };
    filters: { status: string; search: string };
}

const formatStatus = (value?: string | null) => {
    if (!value) return 'Unavailable';
    const cleaned = value.replaceAll('_', ' ').toLowerCase();
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

export default function ShopReviews({ shops, filters }: Props) {
    const [selected, setSelected] = useState<number | null>(null);
    const [search, setSearch] = useState(filters.search);
    const [status, setStatus] = useState(filters.status);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkReason, setBulkReason] = useState('');
    const [bulkEvidenceConfirmed, setBulkEvidenceConfirmed] = useState(false);
    const [bulkProcessing, setBulkProcessing] = useState(false);
    const [bulkError, setBulkError] = useState('');
    const [bulkSummary, setBulkSummary] = useState<BulkDecisionSummary | null>(null);
    useEffect(() => { setStatus(filters.status); setSearch(filters.search); }, [filters.status, filters.search]);
    const form = useForm({ review_token: '', evidence_confirmed: false, reason: '' });
    const open = (shop: ReviewShop) => { setSelected(shop.id); form.setData({ review_token: shop.review_token, evidence_confirmed: false, reason: '' }); form.clearErrors(); };
    const filter = (nextStatus: string) => { setStatus(nextStatus); router.get(route('admin.shops.index'), { status: nextStatus, search }, { preserveState: false }); };
    const statusOptions = { pending_approval: 'Pending', approved: 'Approved', rejected: 'Rejected', legacy: 'Legacy — needs review', all: 'All shops' };

    const pendingShops = useMemo(() => shops.data.filter(shop => shop.review_status === 'pending_approval'), [shops.data]);
    const pendingIdSet = useMemo(() => new Set(pendingShops.map(shop => shop.id)), [pendingShops]);
    useEffect(() => {
        setSelectedIds(previous => previous.filter(id => pendingIdSet.has(id)));
    }, [pendingIdSet]);
    const selectedShops = useMemo(() => pendingShops.filter(shop => selectedIds.includes(shop.id)), [pendingShops, selectedIds]);
    const allPendingSelected = pendingShops.length > 0 && selectedShops.length === pendingShops.length;
    const toggleAllPending = () => {
        setBulkError('');
        setSelectedIds(allPendingSelected ? [] : pendingShops.map(shop => shop.id));
    };
    const toggleOne = (id: number) => {
        setBulkError('');
        setSelectedIds(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
    };

    const runBulk = async (action: 'approved' | 'rejected') => {
        if (bulkProcessing || selectedShops.length === 0) return;
        const trimmed = bulkReason.trim();
        if (action === 'rejected' && trimmed.length < 5) {
            setBulkError('Enter shared rejection feedback of at least 5 characters.');
            return;
        }
        if (action === 'approved' && !bulkEvidenceConfirmed) {
            setBulkError('Confirm that both current documents were inspected for each selected shop.');
            return;
        }
        setBulkProcessing(true);
        setBulkError('');
        setBulkSummary(null);
        const endpoint = typeof window !== 'undefined' ? `${window.location.pathname.replace(/\/$/, '')}/bulk` : route('admin.shops.bulk');
        try {
            const response = await axios.post(
                endpoint,
                {
                    action,
                    ...(action === 'rejected' ? { reason: trimmed } : { evidence_confirmed: true }),
                    items: selectedShops.map(shop => ({ id: shop.id, review_token: shop.review_token })),
                },
                { headers: { Accept: 'application/json' }, validateStatus: code => code < 500 },
            );
            if (response.status === 403) {
                setBulkError(response.data?.message ?? 'Your account cannot review shops.');
                return;
            }
            if (response.status === 422 && !response.data?.results) {
                const errors = Object.values(response.data?.errors ?? {}).flat() as string[];
                setBulkError(errors[0] ?? response.data?.message ?? 'Check your selection and required fields.');
                return;
            }
            const summary = response.data as BulkDecisionSummary;
            setBulkSummary(summary);
            const remaining = summary.results.filter(item => item.status !== 'succeeded').map(item => item.id);
            setSelectedIds(remaining);
            if (remaining.length === 0) {
                setBulkReason('');
                setBulkEvidenceConfirmed(false);
            }
            router.reload({ only: ['shops'] });
        } catch (error) {
            if (axios.isAxiosError(error)) {
                setBulkError(error.response?.data?.message ?? 'Could not record bulk shop decisions.');
            } else {
                setBulkError('Could not record bulk shop decisions.');
            }
        } finally {
            setBulkProcessing(false);
        }
    };

    return <DashboardLayout title="Shop reviews" subtitle="Review each shop independently of the seller account.">
        <Head title="Shop reviews" />
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Shop review statuses">
            {Object.entries(statusOptions).map(([value, label]) => (
                <button
                    key={value}
                    type="button"
                    aria-pressed={status === value}
                    onClick={() => filter(value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${status === value ? 'border-[#E00D42] bg-[#E00D42] text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                    {label}
                </button>
            ))}
        </div>
        <form onSubmit={e => { e.preventDefault(); filter(status); }} className="mb-5 flex flex-wrap gap-3">
            <label className="sr-only" htmlFor="shop-review-search">Search shop or seller email</label>
            <input id="shop-review-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Shop name or seller email" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" />
            <label className="sr-only" htmlFor="shop-review-status">Review state</label>
            <select id="shop-review-status" value={status} onChange={e => filter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
                {Object.entries(statusOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <button className="rounded-lg border border-slate-300 px-4 py-2 font-semibold">Search</button>
        </form>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <p>{shops.total} matching shops</p>
            {pendingShops.length > 0 && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={allPendingSelected}
                        disabled={bulkProcessing}
                        onChange={toggleAllPending}
                        className="h-4 w-4 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                    />
                    Select all pending on this page ({pendingShops.length})
                </label>
            )}
        </div>
        {bulkSummary && <BulkDecisionResults summary={bulkSummary} onDismiss={() => setBulkSummary(null)} itemLabel="Shop" />}
        {selectedShops.length > 0 && (
            <div role="region" aria-label="Bulk shop review actions" className="sticky top-2 z-20 mb-4 rounded-xl border border-slate-300 bg-white p-4 shadow-md space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                        {selectedShops.length} pending shop{selectedShops.length === 1 ? '' : 's'} selected
                    </p>
                    <button
                        type="button"
                        disabled={bulkProcessing}
                        onClick={() => { setSelectedIds([]); setBulkError(''); setBulkEvidenceConfirmed(false); }}
                        className="text-xs font-semibold text-slate-700 underline hover:text-slate-900 cursor-pointer disabled:opacity-50"
                    >
                        Clear selection
                    </button>
                </div>
                <label className="block text-xs font-semibold text-slate-700">
                    <span className="mb-1 flex items-center justify-between">
                        <span>Shared rejection feedback (5–1000 chars)</span>
                        <span className="font-normal text-slate-500">{bulkReason.trim().length}/1000</span>
                    </span>
                    <input
                        type="text"
                        value={bulkReason}
                        onChange={e => { setBulkReason(e.target.value); setBulkError(''); }}
                        maxLength={1000}
                        disabled={bulkProcessing}
                        placeholder="Explain what needs correction before resubmission"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#E00D42] focus:ring-[#E00D42]"
                    />
                </label>
                <label className="flex items-start gap-2 text-xs text-slate-700">
                    <input
                        type="checkbox"
                        checked={bulkEvidenceConfirmed}
                        disabled={bulkProcessing}
                        onChange={e => { setBulkEvidenceConfirmed(e.target.checked); setBulkError(''); }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                    />
                    <span>I opened and inspected both the seller ID and business permit in this session for every shop I am approving. Uninspected shops are safely blocked by the server.</span>
                </label>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        disabled={bulkProcessing || bulkReason.trim().length < 5}
                        onClick={() => runBulk('rejected')}
                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                        {bulkProcessing ? 'Saving…' : 'Reject selected'}
                    </button>
                    <button
                        type="button"
                        disabled={bulkProcessing || !bulkEvidenceConfirmed}
                        onClick={() => runBulk('approved')}
                        className="rounded-lg bg-[#E00D42] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#c10b38] disabled:opacity-50 cursor-pointer"
                    >
                        {bulkProcessing ? 'Saving…' : 'Approve inspected selected'}
                    </button>
                </div>
                {bulkError && <p role="alert" className="text-xs font-medium text-rose-700">{bulkError}</p>}
            </div>
        )}
        <div className="space-y-4">
            {shops.data.map(shop => {
                const isPending = shop.review_status === 'pending_approval';
                const checked = selectedIds.includes(shop.id);
                return <section key={shop.id} className={`rounded-lg border bg-white p-5 shadow-sm ${checked ? 'border-[#E00D42] ring-1 ring-[#E00D42]/30' : 'border-slate-300'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        {isPending && (
                            <input
                                type="checkbox"
                                checked={checked}
                                disabled={bulkProcessing}
                                onChange={() => toggleOne(shop.id)}
                                aria-label={`Select ${shop.name}`}
                                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                            />
                        )}
                        <div className="min-w-0">
                            <h2 className="text-lg font-bold break-words">{shop.name}</h2>
                            <p className="text-sm text-slate-600 break-words">{shop.user?.name} · {shop.user?.email}</p>
                            <p className="mt-2 text-sm">Account review: {formatStatus(shop.user?.kyc_status)} · Account activity: {formatStatus(shop.user?.status)}</p>
                            <p className="text-sm">Shop review: {shop.review_status ? formatStatus(shop.review_status) : 'Missing legacy provenance'} · Shop activity: {formatStatus(shop.status)} · {shop.eligible ? 'Eligible for new work' : 'New work blocked'}</p>
                        </div>
                    </div>
                    <button type="button" onClick={() => selected === shop.id ? setSelected(null) : open(shop)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">{selected === shop.id ? 'Close details' : 'Review details'}</button>
                </div>
                {selected === shop.id && <div className="mt-4 space-y-4 border-t border-slate-300 pt-4">
                    <dl className="grid gap-2 text-sm sm:grid-cols-2">
                        <div><dt className="font-semibold">Master category</dt><dd>{shop.root_category?.name ?? 'Missing category'}</dd></div>
                        <div><dt className="font-semibold">Shop contact</dt><dd>{shop.phone ?? 'Missing contact'}</dd></div>
                        <div><dt className="font-semibold">Seller birth date</dt><dd>{shop.owner_birthday ?? 'Missing birth date'}{shop.owner_age !== null ? ` · ${shop.owner_age} years old` : ''}</dd></div>
                        <div className="sm:col-span-2"><dt className="font-semibold">Shop address</dt><dd>{shop.address ?? 'Missing address'}, {shop.city ?? 'Missing city'}</dd></div>
                    </dl>
                    <div className="flex flex-wrap gap-4 text-sm">{Object.entries(shop.documents).map(([kind, href]) => href ? <a key={kind} href={href} target="_blank" rel="noopener noreferrer" className="text-[#E00D42] underline">Inspect current {kind === 'id' ? 'seller identity document' : 'shop business permit'}</a> : <span key={kind} className="text-red-700">Missing {kind === 'id' ? 'identity document' : 'shop permit'}</span>)}</div>
                    {shop.review_issues.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-red-700">{shop.review_issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
                    {shop.review_status === 'pending_approval' && <div className="space-y-3">
                        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.data.evidence_confirmed} onChange={e => form.setData('evidence_confirmed', e.target.checked)} className="mt-1 rounded border-slate-300 text-[#E00D42]" />I opened and inspected both current documents and checked this shop’s details and category.</label>
                        <label className="block text-sm font-semibold">Rejection reason<textarea value={form.data.reason} onChange={e => form.setData('reason', e.target.value)} maxLength={1000} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" /></label>
                        {Object.entries(form.errors).map(([field, error]) => <p key={field} className="text-sm text-red-700">{error}</p>)}
                        <div className="flex flex-wrap gap-3">
                            <button type="button" disabled={form.processing || !form.data.evidence_confirmed || shop.review_issues.length > 0} onClick={() => form.post(route('admin.shops.approve', shop.id), { preserveScroll: true })} className="rounded-lg bg-[#E00D42] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve this shop</button>
                            <button type="button" disabled={form.processing || form.data.reason.trim().length < 5} onClick={() => form.post(route('admin.shops.reject', shop.id), { preserveScroll: true })} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-50">Reject with feedback</button>
                        </div>
                    </div>}
                    {shop.review_status === null && <p className="text-sm text-slate-600">The seller must submit this shop’s actual details and permit before an independent review. No old approval is inferred.</p>}
                    <div><h3 className="mb-2 font-semibold">Recorded decisions</h3><ShopReviewHistory decisions={shop.decision_history} /></div>
                </div>}
            </section>;
            })}
            {!shops.data.length && <div className="rounded-lg border border-slate-300 bg-white p-6 text-sm text-slate-600">
                {filters.search || (filters.status && filters.status !== 'pending_approval')
                    ? <p>No shops match these filters.</p>
                    : <><p className="font-semibold text-slate-900">No shops waiting for approval.</p>
                        <p className="mt-1">When a new seller signs up, their shop appears here. Check its documents and approve it before it can sell.</p></>}
            </div>}
        </div>
        {shops.total > 0 && shops.links.length > 3 && (
            <nav aria-label="Shop review pages" className="mt-5 flex flex-wrap gap-2">{shops.links.map((link, index) => link.url ? <Link key={index} href={link.url} aria-current={link.active ? 'page' : undefined} className={`rounded-lg border border-slate-300 px-3 py-2 text-sm ${link.active ? 'border-brand-500 bg-brand-50 text-brand-700' : 'bg-white'}`} dangerouslySetInnerHTML={{ __html: link.label }} /> : <span key={index} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-400" dangerouslySetInnerHTML={{ __html: link.label }} />)}</nav>
        )}
    </DashboardLayout>;
}
