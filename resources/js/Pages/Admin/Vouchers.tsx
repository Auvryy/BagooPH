import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import DashboardLayout from '@/Layouts/DashboardLayout';
import { PaginatedData } from '@/types';
import CampaignForm from '@/Components/Vouchers/CampaignForm';
import CampaignActionDialog, { CampaignAction } from '@/Components/Vouchers/CampaignActionDialog';
import CampaignTable from '@/Components/Vouchers/CampaignTable';
import CampaignStats from '@/Components/Vouchers/CampaignStats';
import { Campaign, CampaignStats as Stats } from '@/Components/Vouchers/campaignTypes';

export default function AdminVouchers({ campaigns, stats, filters = {} }: { campaigns: PaginatedData<Campaign>; stats: Stats; filters?: { search?: string; status?: string; issuer?: string } }) {
    const [editor, setEditor] = useState<{ campaign: Campaign | null } | null>(null);
    const [decision, setDecision] = useState<{ campaign: Campaign; action: CampaignAction } | null>(null);
    const [search, setSearch] = useState(filters.search ?? '');
    const [status, setStatus] = useState(filters.status ?? 'all');
    const [issuer, setIssuer] = useState(filters.issuer ?? 'all');
    const applyFilters = (next: { search?: string; status?: string; issuer?: string }) => {
        const merged = { search: next.search ?? search, status: next.status ?? status, issuer: next.issuer ?? issuer };
        const params: Record<string, string> = {};
        if (merged.search.trim()) params.search = merged.search.trim();
        if (merged.status && merged.status !== 'all') params.status = merged.status;
        if (merged.issuer && merged.issuer !== 'all') params.issuer = merged.issuer;
        router.get(route('admin.vouchers.index'), params, { preserveState: true, preserveScroll: true });
    };
    return <DashboardLayout title="Voucher campaigns" subtitle="Bagoo-funded offers, approved spending ceilings and reasoned shop suspensions" actions={
        <button type="button" onClick={() => setEditor({ campaign: null })} className="flex min-h-10 items-center gap-2 rounded-control bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600"><Plus className="h-4 w-4" />New Bagoo voucher</button>
    }>
        <Head title="Voucher campaigns — BagooPH Admin" />
        <div className="space-y-4">
            <p className="inline-flex rounded-chip bg-info-soft px-2.5 py-1 text-[13px] font-medium text-info">Bagoo vouchers are paid from platform commission. Sellers keep their full share.</p>
            <CampaignStats stats={stats} />
            <form onSubmit={e => { e.preventDefault(); applyFilters({}); }} className="flex flex-wrap items-center gap-2 rounded-card border border-line-200 bg-white p-3">
                <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                    <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search voucher name or code" className="w-full rounded-control border border-line-300 bg-white py-2 pl-9 pr-3 text-sm" />
                </div>
                <select aria-label="Filter by status" value={status} onChange={e => { setStatus(e.target.value); applyFilters({ status: e.target.value }); }} className="rounded-control border border-line-300 bg-white pl-3 pr-8 py-2 text-sm">
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="paused">Paused</option>
                    <option value="draft">Draft</option>
                    <option value="suspended">Suspended</option>
                    <option value="expired">Expired</option>
                    <option value="archived">Archived</option>
                </select>
                <select aria-label="Filter by issuer" value={issuer} onChange={e => { setIssuer(e.target.value); applyFilters({ issuer: e.target.value }); }} className="rounded-control border border-line-300 bg-white pl-3 pr-8 py-2 text-sm">
                    <option value="all">All issuers</option>
                    <option value="platform">Platform (Bagoo)</option>
                    <option value="shop">Shop vouchers</option>
                </select>
                <button type="submit" className="rounded-control border border-line-300 bg-white px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-surface-100">Filter</button>
            </form>
            <CampaignTable campaigns={campaigns} platform onEdit={campaign => setEditor({ campaign })} onAction={(campaign, action) => setDecision({ campaign, action })} onCreate={() => setEditor({ campaign: null })} />
        </div>
        {editor && <CampaignForm campaign={editor.campaign} platform onClose={() => setEditor(null)} />}
        {decision && <CampaignActionDialog {...decision} platform onClose={() => setDecision(null)} />}
    </DashboardLayout>;
}
