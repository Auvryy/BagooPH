import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import { Search } from 'lucide-react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { Badge, inputClasses } from '@/Components/ui';
import { PaginatedData, Product } from '@/types';
import AdminDirectoryPagination from '@/Components/AdminDirectoryPagination';
import BulkDecisionResults, { BulkDecisionSummary } from '@/Components/BulkDecisionResults';

type AdminProductRow = Product & {
    source_token?: string | null;
    moderation_actions?: ('remove' | 'reinstate')[];
    moderation_eligible?: boolean;
};

type Filters = { search?: string; shop?: string | number; category?: string | number; status?: string; compliance?: string; stock?: string };
interface Props {
    products: PaginatedData<AdminProductRow>;
    moderationBaseUrl: string;
    filters?: Filters;
    shops?: { id: number; name: string }[];
    categories?: { id: number; name: string }[];
}

const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export default function AdminProducts({ products, moderationBaseUrl, filters = {}, shops = [], categories = [] }: Props) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkReason, setBulkReason] = useState('');
    const [bulkProcessing, setBulkProcessing] = useState(false);
    const [bulkError, setBulkError] = useState('');
    const [bulkSummary, setBulkSummary] = useState<BulkDecisionSummary | null>(null);
    const first = useRef(true);
    const apply = (next: Filters) => router.get(moderationBaseUrl, Object.fromEntries(Object.entries({ ...filters, ...next }).filter(([, v]) => v !== '' && v !== undefined && v !== null)), { preserveState: true, preserveScroll: true, replace: true });
    // Search as you type, after a short pause.
    useEffect(() => {
        if (first.current) { first.current = false; return; }
        const timer = setTimeout(() => apply({ search }), 350);
        return () => clearTimeout(timer);
    }, [search]);

    const selectableRows = useMemo(
        () => products.data.filter(product => Boolean(product.source_token)),
        [products.data],
    );
    const visibleIds = useMemo(() => new Set(selectableRows.map(product => product.id)), [selectableRows]);
    useEffect(() => {
        setSelectedIds(previous => previous.filter(id => visibleIds.has(id)));
    }, [visibleIds]);

    const selectedRows = useMemo(
        () => selectableRows.filter(product => selectedIds.includes(product.id)),
        [selectableRows, selectedIds],
    );
    const allSelected = selectableRows.length > 0 && selectedRows.length === selectableRows.length;
    const toggleAll = () => {
        setBulkError('');
        setSelectedIds(allSelected ? [] : selectableRows.map(product => product.id));
    };
    const toggleOne = (id: number) => {
        setBulkError('');
        setSelectedIds(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
    };

    const removeCount = selectedRows.filter(row => row.moderation_actions?.includes('remove')).length;
    const reinstateCount = selectedRows.filter(row => row.moderation_actions?.includes('reinstate') && row.moderation_eligible !== false).length;

    const runBulk = async (action: 'remove' | 'reinstate') => {
        if (bulkProcessing || selectedRows.length === 0) return;
        const trimmed = bulkReason.trim();
        if (trimmed.length < 5) {
            setBulkError('Enter a shared reason of at least 5 characters.');
            return;
        }
        setBulkProcessing(true);
        setBulkError('');
        setBulkSummary(null);
        try {
            const response = await axios.post(
                `${moderationBaseUrl.replace(/\/$/, '')}/moderation/bulk`,
                {
                    action,
                    reason: trimmed,
                    items: selectedRows.map(row => ({ id: row.id, source_token: row.source_token })),
                },
                { headers: { Accept: 'application/json' }, validateStatus: status => status < 500 },
            );
            if (response.status === 403) {
                setBulkError(response.data?.message ?? 'Your account cannot moderate products.');
                return;
            }
            if (response.status === 422 && !response.data?.results) {
                const errors = Object.values(response.data?.errors ?? {}).flat() as string[];
                setBulkError(errors[0] ?? response.data?.message ?? 'Check the shared reason and selection.');
                return;
            }
            const summary = response.data as BulkDecisionSummary;
            setBulkSummary(summary);
            const remaining = summary.results.filter(item => item.status !== 'succeeded').map(item => item.id);
            setSelectedIds(remaining);
            if (remaining.length === 0) setBulkReason('');
            router.reload({ only: ['products'] });
        } catch (error) {
            if (axios.isAxiosError(error)) {
                setBulkError(error.response?.data?.message ?? 'Could not record bulk moderation decisions.');
            } else {
                setBulkError('Could not record bulk moderation decisions.');
            }
        } finally {
            setBulkProcessing(false);
        }
    };

    const active = Boolean(filters.search || filters.shop || filters.category || filters.status || filters.compliance || filters.stock);
    const select = (key: keyof Filters, label: string, options: [string, string][]) => <label className="block min-w-0">
        <span className="sr-only">{label}</span>
        <select value={String(filters[key] ?? '')} onChange={event => apply({ [key]: event.target.value })} className={inputClasses}>
            <option value="">{label}</option>
            {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
    </label>;

    return <DashboardLayout title="Product compliance" subtitle="Review marketplace listings and preserve purchased-item history">
        <Head title="Product compliance — Bagoo Admin" />
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))]">
            <label className="relative block">
                <span className="sr-only">Search products</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" aria-hidden="true" />
                <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search product name" className={`${inputClasses} pl-9`} />
            </label>
            {select('shop', 'All shops', shops.map(item => [String(item.id), item.name]))}
            {select('category', 'All categories', categories.map(item => [String(item.id), item.name]))}
            {select('status', 'Any seller status', [['active', 'Active'], ['draft', 'Draft']])}
            {select('compliance', 'Any compliance', [['allowed', 'Allowed'], ['restricted', 'Restricted']])}
            {select('stock', 'Any stock', [['low', 'Low (1–5)'], ['out', 'Out of stock']])}
        </div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-600">
            <span>{products.total ?? products.data.length} product{(products.total ?? products.data.length) === 1 ? '' : 's'}{active ? ((products.total ?? products.data.length) === 1 ? ' matches these filters' : ' match these filters') : ''}</span>
            {active && <button type="button" onClick={() => { setSearch(''); router.get(moderationBaseUrl, {}, { preserveScroll: true, replace: true }); }} className="font-semibold text-ink-700 underline">Clear filters</button>}
        </div>
        {bulkSummary && <BulkDecisionResults summary={bulkSummary} onDismiss={() => setBulkSummary(null)} itemLabel="Product" />}
        {selectedRows.length > 0 && (
            <div role="region" aria-label="Bulk product compliance actions" className="sticky top-2 z-20 mb-4 rounded-xl border border-slate-300 bg-white p-4 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                        {selectedRows.length} product{selectedRows.length === 1 ? '' : 's'} selected
                        <span className="ml-2 text-xs font-normal text-slate-600">
                            {removeCount} restrictable · {reinstateCount} reinstatable
                        </span>
                    </p>
                    <button
                        type="button"
                        disabled={bulkProcessing}
                        onClick={() => { setSelectedIds([]); setBulkError(''); }}
                        className="text-xs font-semibold text-slate-700 underline hover:text-slate-900 cursor-pointer disabled:opacity-50"
                    >
                        Clear selection
                    </button>
                </div>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <label className="min-w-0 flex-1">
                        <span className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                            <span>Shared reason and seller feedback (5–1000 chars)</span>
                            <span className="font-normal text-slate-500">{bulkReason.trim().length}/1000</span>
                        </span>
                        <input
                            type="text"
                            value={bulkReason}
                            onChange={event => { setBulkReason(event.target.value); setBulkError(''); }}
                            maxLength={1000}
                            disabled={bulkProcessing}
                            placeholder="Explain the compliance removal or reinstatement decision"
                            className={inputClasses}
                        />
                    </label>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={bulkProcessing || bulkReason.trim().length < 5}
                            onClick={() => runBulk('remove')}
                            className="rounded-lg bg-[#E00D42] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#c10b38] disabled:opacity-50 cursor-pointer"
                        >
                            {bulkProcessing ? 'Saving…' : 'Restrict selected'}
                        </button>
                        <button
                            type="button"
                            disabled={bulkProcessing || bulkReason.trim().length < 5}
                            onClick={() => runBulk('reinstate')}
                            className="rounded-lg border border-emerald-700 bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                        >
                            {bulkProcessing ? 'Saving…' : 'Reinstate selected'}
                        </button>
                    </div>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                    Each listing is checked against its live state token individually; conflicts are reported without overwriting changed rows.
                </p>
                {bulkError && <p role="alert" className="mt-2 text-xs font-medium text-rose-700">{bulkError}</p>}
            </div>
        )}
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-300 bg-slate-50 text-xs text-slate-600"><tr>
                        <th className="relative w-11 px-4 py-3">
                            <input
                                type="checkbox"
                                checked={allSelected}
                                onChange={toggleAll}
                                disabled={selectableRows.length === 0 || bulkProcessing}
                                aria-label="Select all products on this page"
                                className="h-4 w-4 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                            />
                        </th>
                        <th className="px-4 py-3">Product</th><th className="px-4 py-3">Shop</th><th className="px-4 py-3">Listing price</th>
                        <th className="px-4 py-3">Seller status</th><th className="px-4 py-3">Compliance</th><th className="px-4 py-3 text-right">Review</th>
                    </tr></thead>
                    <tbody className="divide-y divide-slate-200">
                        {products.data.length === 0 ? <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-500">{active ? 'No products match these filters.' : 'No product listings to review.'}</td></tr> : products.data.map(product => {
                            const checked = selectedIds.includes(product.id);
                            return <tr key={product.id} className={checked ? 'bg-rose-50/40' : undefined}>
                                <td className="px-4 py-4">
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={!product.source_token || bulkProcessing}
                                        onChange={() => toggleOne(product.id)}
                                        aria-label={`Select ${product.name}`}
                                        className="h-4 w-4 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                                    />
                                </td>
                                <td className="px-4 py-4"><p className="font-semibold text-slate-900">{product.name}</p><p className="mt-1 text-xs text-slate-500">{product.stock} units in stock · {product.category?.name ?? 'Category unavailable'}</p></td>
                                <td className="px-4 py-4">{product.shop?.name ?? 'Shop unavailable'}</td>
                                <td className="px-4 py-4 font-semibold">{money.format(Number(product.price))}</td>
                                <td className="px-4 py-4 capitalize">{product.status}</td>
                                <td className="px-4 py-4"><Badge tone={product.compliance_restricted ? 'danger' : 'success'}>{product.compliance_restricted ? 'Restricted' : 'Allowed'}</Badge></td>
                                <td className="px-4 py-4 text-right"><Link href={moderationBaseUrl + '/' + product.id + '/moderation'} className="inline-block whitespace-nowrap rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:border-[#E00D42] hover:text-[#E00D42]">Review</Link></td>
                            </tr>;
                        })}
                    </tbody>
                </table>
            </div>
            <AdminDirectoryPagination page={products} kind="products" />
        </div>
    </DashboardLayout>;
}
