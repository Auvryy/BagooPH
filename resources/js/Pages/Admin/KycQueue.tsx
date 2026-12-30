import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import DashboardLayout from '@/Layouts/DashboardLayout';
import BulkDecisionResults, { BulkDecisionSummary } from '@/Components/BulkDecisionResults';
import { PaginatedData, User } from '@/types';
import {
    ShieldCheck,
    ShieldAlert,
    Clock,
    Search,
    Filter,
    Eye,
    Check,
    X,
    ExternalLink,
    FileText,
    Store,
    Truck,
    UserCheck,
    AlertTriangle,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    Sparkles,
    User as UserIcon,
    Phone,
    Mail,
    MapPin,
    Layers,
    FileCheck
} from 'lucide-react';

type DocumentKind = 'id' | 'permit' | 'license' | 'orcr' | 'franchise';

interface KycApplicant extends User {
    application_details: import('@/Components/ApplicationFields').ApplicationDetails;
    birthday?: string | null;
    review_age: number | null;
    logistics_company?: {
        name: string;
        contact_email?: string | null;
        contact_phone?: string | null;
        address?: string | null;
        status: string;
        is_active: boolean;
    } | null;
    review_token: string;
    required_documents: DocumentKind[];
    review_issues: string[];
    shop_category: { id: number; name: string; eligible: boolean; is_active: boolean; parent_id: number | null } | null;
    decision_history: {
        id: number;
        decision: string;
        reason: string | null;
        reviewer: string;
        reviewed_at: string;
        account_status: string;
        documents: Record<string, string | null>;
    }[];
}

interface KycQueueProps {
    applicants: PaginatedData<KycApplicant>;
    filters: {
        status: string;
        role: string;
        search: string;
    };
    stats: {
        pending_count: number;
        approved_count: number;
        rejected_count: number;
        total_count: number;
        pending_sellers: number;
        pending_couriers: number;
        pending_buyers: number;
    };
}

export default function KycQueue({ applicants, filters, stats }: KycQueueProps) {
    const [search, setSearch] = useState(filters.search || '');
    const [selectedStatus, setSelectedStatus] = useState(filters.status || 'pending_approval');
    const [selectedRole, setSelectedRole] = useState(filters.role || 'all');

    // Inspect Document Modal State
    const [inspectingApplicant, setInspectingApplicant] = useState<KycApplicant | null>(null);
    const [activeDocTab, setActiveDocTab] = useState<'id' | 'permit' | 'license' | 'orcr' | 'franchise'>('id');
    const [evidenceConfirmed, setEvidenceConfirmed] = useState(false);
    const [openedEvidence, setOpenedEvidence] = useState<Record<number, DocumentKind[]>>({});
    const [approvalProcessing, setApprovalProcessing] = useState(false);
    const [reviewError, setReviewError] = useState('');
    const decisionPending = useRef(false);

    // Reject Modal State
    const [rejectingApplicant, setRejectingApplicant] = useState<KycApplicant | null>(null);
    const { data: rejectData, setData: setRejectData, post: postReject, processing: rejectProcessing, reset: resetReject, errors: rejectErrors, clearErrors: clearRejectErrors } = useForm({
        reason: '',
        review_token: '',
    });

    // Bulk Selection State
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkReason, setBulkReason] = useState('');
    const [bulkEvidenceConfirmed, setBulkEvidenceConfirmed] = useState(false);
    const [bulkProcessing, setBulkProcessing] = useState(false);
    const [bulkError, setBulkError] = useState('');
    const [bulkSummary, setBulkSummary] = useState<BulkDecisionSummary | null>(null);

    const pendingApplicants = useMemo(
        () => applicants.data.filter(applicant => applicant.kyc_status === 'pending_approval'),
        [applicants.data],
    );
    const pendingIdSet = useMemo(() => new Set(pendingApplicants.map(applicant => applicant.id)), [pendingApplicants]);
    useEffect(() => {
        setSelectedIds(previous => previous.filter(id => pendingIdSet.has(id)));
    }, [pendingIdSet]);
    const selectedApplicants = useMemo(
        () => pendingApplicants.filter(applicant => selectedIds.includes(applicant.id)),
        [pendingApplicants, selectedIds],
    );
    const allPendingSelected = pendingApplicants.length > 0 && selectedApplicants.length === pendingApplicants.length;
    const toggleAllPending = () => {
        setBulkError('');
        setSelectedIds(allPendingSelected ? [] : pendingApplicants.map(applicant => applicant.id));
    };
    const toggleOne = (id: number) => {
        setBulkError('');
        setSelectedIds(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
    };

    const runBulk = async (action: 'approved' | 'rejected') => {
        if (bulkProcessing || decisionPending.current || selectedApplicants.length === 0) return;
        const trimmed = bulkReason.trim();
        if (action === 'rejected' && trimmed.length < 5) {
            setBulkError('Enter shared rejection feedback of at least 5 characters.');
            return;
        }
        if (action === 'approved' && !bulkEvidenceConfirmed) {
            setBulkError('Confirm that every required document was inspected in this session.');
            return;
        }
        decisionPending.current = true;
        setBulkProcessing(true);
        setBulkError('');
        setBulkSummary(null);
        const endpoint = typeof window !== 'undefined' ? `${window.location.pathname.replace(/\/$/, '')}/bulk` : route('admin.kyc.bulk');
        try {
            const response = await axios.post(
                endpoint,
                {
                    action,
                    ...(action === 'rejected' ? { reason: trimmed } : { evidence_confirmed: true }),
                    items: selectedApplicants.map(applicant => ({ id: applicant.id, review_token: applicant.review_token })),
                },
                { headers: { Accept: 'application/json' }, validateStatus: code => code < 500 },
            );
            if (response.status === 403) {
                setBulkError(response.data?.message ?? 'Your account cannot review KYC applications.');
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
            router.reload({ only: ['applicants', 'stats'] });
        } catch (error) {
            if (axios.isAxiosError(error)) {
                setBulkError(error.response?.data?.message ?? 'Could not record bulk KYC decisions.');
            } else {
                setBulkError('Could not record bulk KYC decisions.');
            }
        } finally {
            decisionPending.current = false;
            setBulkProcessing(false);
        }
    };

    const decisionProcessing = approvalProcessing || rejectProcessing || bulkProcessing;
    const closeInspector = () => {
        if (!rejectingApplicant && !decisionPending.current && !decisionProcessing) setInspectingApplicant(null);
    };
    const closeRejection = () => {
        if (!decisionPending.current && !decisionProcessing) setRejectingApplicant(null);
    };
    const openInspector = (applicant: KycApplicant, document: DocumentKind = applicant.required_documents[0] || 'id') => {
        if (decisionPending.current || decisionProcessing) return;
        setInspectingApplicant(applicant);
        setActiveDocTab(document);
        setEvidenceConfirmed(false);
        setOpenedEvidence(previous => ({ ...previous, [applicant.id]: [] }));
        setReviewError('');
    };

    const handleFilterChange = (newStatus?: string, newRole?: string) => {
        const s = newStatus !== undefined ? newStatus : selectedStatus;
        const r = newRole !== undefined ? newRole : selectedRole;
        setSelectedStatus(s);
        setSelectedRole(r);

        router.get(
            route('admin.kyc.index'),
            {
                status: s,
                role: r,
                search: search,
            },
            {
                preserveState: true,
                preserveScroll: true,
            }
        );
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        handleFilterChange();
    };

    const handleApprove = (applicant: KycApplicant) => {
        if (decisionPending.current || decisionProcessing || !evidenceConfirmed || applicant.review_issues.length > 0) return;
        decisionPending.current = true;
        setApprovalProcessing(true);
        setReviewError('');
        router.post(route('admin.kyc.approve', applicant.id), {
            review_token: applicant.review_token,
            evidence_confirmed: evidenceConfirmed,
        }, {
            preserveScroll: true,
            onSuccess: () => setInspectingApplicant(null),
            onError: (errors) => setReviewError(Object.values(errors).join(' ')),
            onFinish: () => { decisionPending.current = false; setApprovalProcessing(false); },
        });
    };

    const openRejectModal = (applicant: KycApplicant) => {
        if (decisionPending.current || decisionProcessing) return;
        setEvidenceConfirmed(false);
        setReviewError('');
        clearRejectErrors();
        setRejectingApplicant(applicant);
        setRejectData({ reason: '', review_token: applicant.review_token });
    };

    const handleRejectSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!rejectingApplicant || decisionPending.current || decisionProcessing) return;
        decisionPending.current = true;

        postReject(route('admin.kyc.reject', rejectingApplicant.id), {
            preserveScroll: true,
            onSuccess: () => {
                setRejectingApplicant(null);
                resetReject();
                if (inspectingApplicant?.id === rejectingApplicant.id) {
                    setInspectingApplicant(null);
                }
            },
            onFinish: () => { decisionPending.current = false; },
        });
    };

    const fillPresetReason = (preset: string) => {
        if (decisionPending.current || decisionProcessing) return;
        setRejectData('reason', preset);
    };

    const getAvailableDocs = (applicant: KycApplicant) => {
        const docs: { key: DocumentKind; label: string; path: string | null | undefined }[] = [
            { key: 'id', label: 'Gov ID', path: applicant.id_document_path },
            { key: 'permit', label: 'Business Permit', path: applicant.business_permit_path },
            { key: 'license', label: "Driver's License", path: applicant.driver_license_path },
            { key: 'orcr', label: 'Vehicle OR/CR', path: applicant.or_cr_path },
            { key: 'franchise', label: 'Franchise Certificate', path: applicant.franchise_document_path },
        ];
        return docs.filter(doc => applicant.required_documents.includes(doc.key) || doc.path);
    };

    const getDocPath = (applicant: User, type: 'id' | 'permit' | 'license' | 'orcr' | 'franchise') => {
        switch (type) {
            case 'id': return applicant.id_document_path;
            case 'permit': return applicant.business_permit_path;
            case 'license': return applicant.driver_license_path;
            case 'orcr': return applicant.or_cr_path;
            case 'franchise': return applicant.franchise_document_path;
        }
    };

    const wasEvidenceOpened = (applicant: KycApplicant, document: DocumentKind) =>
        openedEvidence[applicant.id]?.includes(document) ?? false;

    const requiredEvidenceOpened = (applicant: KycApplicant) =>
        applicant.required_documents.every(document => wasEvidenceOpened(applicant, document));

    const recordOpenedEvidence = (applicantId: number, document: DocumentKind) => {
        setOpenedEvidence(previous => ({
            ...previous,
            [applicantId]: previous[applicantId]?.includes(document)
                ? previous[applicantId]
                : [...(previous[applicantId] ?? []), document],
        }));
    };

    const renderDocumentPreview = (
        path: string | null | undefined,
        documentLabel: string,
        onLoaded: () => void,
        onFailed: () => void,
    ) => {
        if (!path) {
            return (
                <div className="h-96 flex flex-col items-center justify-center text-slate-600 bg-slate-100 rounded-xl border border-dashed border-slate-300">
                    <FileText className="w-12 h-12 mb-2 text-slate-300" />
                    <p className="font-sans text-xs">No document file attached</p>
                </div>
            );
        }

        const isPdf = path.split('?')[0].toLowerCase().endsWith('.pdf');

        if (isPdf) {
            return (
                <div className="h-96 flex flex-col items-center justify-center bg-slate-50 rounded-xl border border-slate-200 p-6 text-center space-y-3">
                    <FileText className="w-16 h-16 text-rose-500" />
                    <div>
                        <p className="font-bold text-sm text-slate-800">PDF Document Uploaded</p>
                        <p className="font-sans text-xs text-slate-500">Access is restricted to the applicant and authorized reviewers.</p>
                    </div>
                    <iframe
                        src={path}
                        title={`${documentLabel} PDF evidence`}
                        onLoad={onLoaded}
                        onError={onFailed}
                        className="h-[28rem] w-full rounded-lg border border-slate-200 bg-white"
                    />
                    <a href={path} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#E00D42] underline">
                        Open PDF in a separate tab if needed
                    </a>
                </div>
            );
        }

        return (
            <div className="relative group bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center min-h-[380px] max-h-[520px] p-2">
                <img
                    src={path}
                    alt={`${documentLabel} submitted for applicant verification`}
                    onLoad={onLoaded}
                    onError={onFailed}
                    className="max-h-[500px] w-auto max-w-full object-contain rounded-lg transition group-hover:scale-[1.01]"
                />
            </div>
        );
    };

    const rejectionDialog = rejectingApplicant ? (
        <Dialog open onClose={closeRejection} className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans">
            <DialogPanel className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
                            <AlertTriangle className="w-4 h-4" />
                        </div>
                        <DialogTitle as="h3" className="font-bold text-sm text-slate-900">
                            Reject Application & Provide Feedback
                        </DialogTitle>
                    </div>
                    <button
                        onClick={closeRejection}
                        disabled={decisionProcessing}
                        type="button"
                        aria-label="Close rejection feedback"
                        className="text-slate-600 hover:text-slate-700 p-1"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                    Specify the reason why <strong>{rejectingApplicant.name}</strong>'s KYC application is rejected. The user will be prompted to resubmit corrected documents on their pending gate screen.
                </p>

                {/* Quick Presets */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                        Quick Fill Presets:
                    </span>
                    <div className="flex flex-wrap gap-1">
                        {[
                            "Blurry or unreadable document scan.",
                            "Expired business permit or government ID.",
                            "Name on ID does not match account applicant name.",
                            "Vehicle OR/CR document is invalid or incomplete.",
                            "Incomplete business address or store details.",
                        ].map((preset, idx) => (
                            <button
                                key={idx}
                                type="button"
                                onClick={() => fillPresetReason(preset)}
                                disabled={decisionProcessing}
                                className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                + {preset}
                            </button>
                        ))}
                    </div>
                </div>

                <form onSubmit={handleRejectSubmit} className="space-y-3">
                    {rejectErrors.review_token && <p role="alert" className="text-xs text-rose-700">{rejectErrors.review_token}</p>}
                    <div>
                        <label htmlFor="kyc-rejection-reason" className="block text-xs font-semibold text-slate-900 mb-1">
                            Feedback & Instructions for Resubmission *
                        </label>
                        <textarea
                            id="kyc-rejection-reason"
                            disabled={decisionProcessing}
                            value={rejectData.reason}
                            onChange={(e) => setRejectData('reason', e.target.value)}
                            rows={4}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 outline-hidden focus:border-rose-600 focus:bg-white transition"
                            placeholder="Explain required corrections in detail..."
                            required
                        />
                        {rejectErrors.reason && (
                            <p className="text-[10px] text-rose-600 mt-1">{rejectErrors.reason}</p>
                        )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={closeRejection}
                            disabled={decisionProcessing}
                            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={decisionProcessing || rejectData.reason.length < 5}
                            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>{rejectProcessing ? 'Rejecting...' : 'Confirm Rejection'}</span>
                        </button>
                    </div>
                </form>
            </DialogPanel>
        </Dialog>
    ) : null;

    return (
        <DashboardLayout
            title="KYC Verification Queue"
            subtitle="Review identification, merchant permits, driver licenses & vehicle registrations"
        >
            <Head title="KYC Verification Queue — BagooPH Admin" />

            <div className="space-y-6">
                {/* 1. Metric Cards Banner */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div 
                        onClick={() => handleFilterChange('pending_approval', 'all')}
                        className={`p-4 rounded-xl border transition cursor-pointer shadow-xs ${
                            selectedStatus === 'pending_approval' 
                                ? 'bg-amber-700 text-white border-amber-600 ring-2 ring-amber-500/20'
                                : 'bg-white border-slate-200 hover:border-amber-400'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className={`text-[10px] font-sans font-bold uppercase tracking-wider ${selectedStatus === 'pending_approval' ? 'text-white' : 'text-slate-500'}`}>
                                Pending Review
                            </span>
                            <Clock className={`w-4 h-4 ${selectedStatus === 'pending_approval' ? 'text-white' : 'text-amber-500'}`} />
                        </div>
                        <p className="text-2xl font-black font-sans mt-1">{stats.pending_count}</p>
                        <div className={`text-[10px] font-sans mt-1 ${selectedStatus === 'pending_approval' ? 'text-white' : 'text-slate-600'}`}>
                            {stats.pending_sellers} Sellers • {stats.pending_couriers} Couriers
                        </div>
                    </div>

                    <div 
                        onClick={() => handleFilterChange('approved', 'all')}
                        className={`p-4 rounded-xl border transition cursor-pointer shadow-xs ${
                            selectedStatus === 'approved' 
                                ? 'bg-emerald-700 text-white border-emerald-700 ring-2 ring-emerald-500/20'
                                : 'bg-white border-slate-200 hover:border-emerald-400'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className={`text-[10px] font-sans font-bold uppercase tracking-wider ${selectedStatus === 'approved' ? 'text-white' : 'text-slate-500'}`}>
                                Approved Accounts
                            </span>
                            <ShieldCheck className={`w-4 h-4 ${selectedStatus === 'approved' ? 'text-white' : 'text-emerald-600'}`} />
                        </div>
                        <p className="text-2xl font-black font-sans mt-1">{stats.approved_count}</p>
                        <span className={`text-[10px] font-sans mt-1 block ${selectedStatus === 'approved' ? 'text-white' : 'text-slate-600'}`}>
                            Active Platform Users
                        </span>
                    </div>

                    <div 
                        onClick={() => handleFilterChange('rejected', 'all')}
                        className={`p-4 rounded-xl border transition cursor-pointer shadow-xs ${
                            selectedStatus === 'rejected' 
                                ? 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500/20' 
                                : 'bg-white border-slate-200 hover:border-rose-400'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className={`text-[10px] font-sans font-bold uppercase tracking-wider ${selectedStatus === 'rejected' ? 'text-white' : 'text-slate-500'}`}>
                                Rejected / Flagged
                            </span>
                            <ShieldAlert className={`w-4 h-4 ${selectedStatus === 'rejected' ? 'text-white' : 'text-rose-500'}`} />
                        </div>
                        <p className="text-2xl font-black font-sans mt-1">{stats.rejected_count}</p>
                        <span className={`text-[10px] font-sans mt-1 block ${selectedStatus === 'rejected' ? 'text-white' : 'text-slate-600'}`}>
                            Awaiting Resubmission
                        </span>
                    </div>

                    <div 
                        onClick={() => handleFilterChange('all', 'all')}
                        className={`p-4 rounded-xl border transition cursor-pointer shadow-xs ${
                            selectedStatus === 'all' 
                                ? 'bg-brand-50 text-brand-700 border-brand-500' 
                                : 'bg-white border-slate-200 hover:border-slate-400'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className={`text-[10px] font-sans font-bold uppercase tracking-wider ${selectedStatus === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
                                Total Processed
                            </span>
                            <Layers className={`w-4 h-4 ${selectedStatus === 'all' ? 'text-white' : 'text-slate-600'}`} />
                        </div>
                        <p className="text-2xl font-black font-sans mt-1">{stats.total_count}</p>
                        <span className={`text-[10px] font-sans mt-1 block ${selectedStatus === 'all' ? 'text-slate-300' : 'text-slate-600'}`}>
                            Across All Roles
                        </span>
                    </div>
                </div>

                {/* 2. Search & Filter Bar */}
                <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        {/* Status Pills */}
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 font-sans text-xs">
                            <button
                                onClick={() => handleFilterChange('pending_approval')}
                                className={`px-3 py-1.5 rounded-lg font-bold transition whitespace-nowrap cursor-pointer ${
                                    selectedStatus === 'pending_approval'
                                        ? 'bg-amber-700 text-white shadow-xs'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                            >
                                Pending Review ({stats.pending_count})
                            </button>
                            <button
                                onClick={() => handleFilterChange('approved')}
                                className={`px-3 py-1.5 rounded-lg font-bold transition whitespace-nowrap cursor-pointer ${
                                    selectedStatus === 'approved'
                                        ? 'bg-emerald-700 text-white shadow-xs'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                            >
                                Approved ({stats.approved_count})
                            </button>
                            <button
                                onClick={() => handleFilterChange('rejected')}
                                className={`px-3 py-1.5 rounded-lg font-bold transition whitespace-nowrap cursor-pointer ${
                                    selectedStatus === 'rejected'
                                        ? 'bg-rose-600 text-white shadow-xs'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                            >
                                Rejected ({stats.rejected_count})
                            </button>
                            <button
                                onClick={() => handleFilterChange('all')}
                                className={`px-3 py-1.5 rounded-lg font-bold transition whitespace-nowrap cursor-pointer ${
                                    selectedStatus === 'all'
                                        ? 'bg-brand-50 text-brand-700'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                            >
                                All Users
                            </button>
                        </div>

                        {/* Search & Role Filter */}
                        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                            <select
                                aria-label="Filter applicants by role"
                                value={selectedRole}
                                onChange={(e) => handleFilterChange(undefined, e.target.value)}
                                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-sans font-bold text-slate-700 outline-hidden focus:border-slate-900"
                            >
                                <option value="all">All Roles</option>
                                <option value="seller">Sellers Only</option>
                                <option value="courier">Couriers Only</option>
                                <option value="buyer">Buyers Only</option>
                            </select>

                            <div className="relative flex-1 sm:w-64">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    aria-label="Search applicants" value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search applicant or email..."
                                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-sans text-slate-900 outline-hidden focus:border-slate-900"
                                />
                            </div>

                            <button
                                type="submit"
                                className="px-3 py-2 border border-line-300 bg-white hover:bg-surface-100 text-ink-900 rounded-lg text-xs font-sans font-bold transition"
                            >
                                Filter
                            </button>
                        </form>
                    </div>
                </div>

                {bulkSummary && <BulkDecisionResults summary={bulkSummary} onDismiss={() => setBulkSummary(null)} itemLabel="Applicant" />}
                {selectedApplicants.length > 0 && (
                    <div role="region" aria-label="Bulk KYC review actions" className="sticky top-2 z-20 rounded-xl border border-slate-300 bg-white p-4 shadow-md space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                                {selectedApplicants.length} pending applicant{selectedApplicants.length === 1 ? '' : 's'} selected
                            </p>
                            <button
                                type="button"
                                disabled={decisionProcessing}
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
                                disabled={decisionProcessing}
                                placeholder="Explain required corrections for resubmission"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#E00D42] focus:ring-[#E00D42]"
                            />
                        </label>
                        <label className="flex items-start gap-2 text-xs text-slate-700">
                            <input
                                type="checkbox"
                                checked={bulkEvidenceConfirmed}
                                disabled={decisionProcessing}
                                onChange={e => { setBulkEvidenceConfirmed(e.target.checked); setBulkError(''); }}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                            />
                            <span>I opened and inspected every required document in this session for each applicant I am approving. Uninspected or incomplete applications are safely blocked by the server.</span>
                        </label>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                disabled={decisionProcessing || bulkReason.trim().length < 5}
                                onClick={() => runBulk('rejected')}
                                className="rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                            >
                                {bulkProcessing ? 'Saving…' : 'Reject selected'}
                            </button>
                            <button
                                type="button"
                                disabled={decisionProcessing || !bulkEvidenceConfirmed}
                                onClick={() => runBulk('approved')}
                                className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                            >
                                {bulkProcessing ? 'Saving…' : 'Approve inspected selected'}
                            </button>
                        </div>
                        {bulkError && <p role="alert" className="text-xs font-medium text-rose-700">{bulkError}</p>}
                    </div>
                )}

                {/* 3. Applicant Data Table */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                    <div role="region" aria-label="KYC application table" tabIndex={0} className="overflow-x-auto focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E00D42]">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-sans font-bold uppercase tracking-wider text-slate-500">
                                    <th className="relative w-10 py-3 pl-4 pr-2">
                                        <input
                                            type="checkbox"
                                            checked={allPendingSelected}
                                            disabled={pendingApplicants.length === 0 || decisionProcessing}
                                            onChange={toggleAllPending}
                                            aria-label="Select all pending applicants on this page"
                                            className="h-4 w-4 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                                        />
                                    </th>
                                    <th className="py-3 px-4">Applicant & Contact</th>
                                    <th className="py-3 px-4">Role & Business Specs</th>
                                    <th className="py-3 px-4">Submitted Documents</th>
                                    <th className="py-3 px-4">KYC Status</th>
                                    <th className="py-3 px-4 text-right">Verification Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs font-sans">
                                {applicants.data.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-12 text-center text-slate-600 font-sans">
                                            <FileCheck className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                                            <p className="text-sm font-bold text-slate-600">No applicants matching criteria</p>
                                            <p className="text-xs">All applications in this filter have been processed.</p>
                                            {selectedStatus === 'pending_approval' && stats.approved_count > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleFilterChange('approved', 'all')}
                                                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                                                >
                                                    View Approved ({stats.approved_count})
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ) : (
                                    applicants.data.map((applicant) => {
                                        const docs = getAvailableDocs(applicant);
                                        const isPending = applicant.kyc_status === 'pending_approval';
                                        const isSelected = selectedIds.includes(applicant.id);
                                        return (
                                            <tr key={applicant.id} className={`transition ${isSelected ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}`}>
                                                <td className="py-3.5 pl-4 pr-2">
                                                    {isPending && (
                                                        <input
                                                            type="checkbox"
                                                            checked={isSelected}
                                                            disabled={decisionProcessing}
                                                            onChange={() => toggleOne(applicant.id)}
                                                            aria-label={`Select ${applicant.name}`}
                                                            className="h-4 w-4 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42]"
                                                        />
                                                    )}
                                                </td>
                                                {/* Applicant */}
                                                <td className="py-3.5 px-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-surface-100 text-ink-700 font-sans font-bold text-xs flex items-center justify-center shrink-0">
                                                            {applicant.name.charAt(0)}
                                                        </div>
                                                        <div>
                                                            <p className="font-bold text-slate-900">{applicant.name}</p>
                                                            <div className="flex items-center gap-2 text-[11px] text-slate-500 font-sans">
                                                                <span className="truncate">{applicant.email}</span>
                                                                {applicant.phone && (
                                                                    <span>• {applicant.phone}</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Role & Specs */}
                                                <td className="py-3.5 px-4 font-sans">
                                                    <div className="space-y-1">
                                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                            applicant.role === 'seller'
                                                                ? 'bg-purple-100 text-purple-800'
                                                                : applicant.role === 'courier'
                                                                ? 'bg-blue-100 text-blue-800'
                                                                : applicant.role === 'admin'
                                                                ? 'bg-red-100 text-red-800'
                                                                : 'bg-emerald-100 text-emerald-800'
                                                        }`}>
                                                            {applicant.role === 'seller' && <Store className="w-3 h-3" />}
                                                            {applicant.role === 'courier' && <Truck className="w-3 h-3" />}
                                                            {applicant.role}
                                                        </span>

                                                        {applicant.role === 'seller' && applicant.shop && (
                                                            <p className="text-[11px] font-bold text-slate-800 truncate">
                                                                {applicant.shop.name} ({applicant.shop.city || 'Metro Manila'})
                                                            </p>
                                                        )}

                                                        {applicant.role === 'courier' && applicant.courier_profile && (
                                                            <p className="text-[11px] text-slate-700">
                                                                {applicant.courier_profile.vehicle_type} • Plate: {applicant.courier_profile.plate_number || 'N/A'}
                                                            </p>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Documents */}
                                                <td className="py-3.5 px-4 font-sans text-[11px]">
                                                    <div className="flex flex-wrap gap-1">
                                                        {docs.map((doc) => {
                                                            const required = applicant.required_documents.includes(doc.key);
                                                            const opened = wasEvidenceOpened(applicant, doc.key);
                                                            const missing = !doc.path;
                                                            const status = missing ? 'missing' : required && !opened ? 'required, not opened' : opened ? 'opened' : 'available';
                                                            return (
                                                                <button
                                                                    key={doc.key}
                                                                    type="button"
                                                                    onClick={() => openInspector(applicant, doc.key)}
                                                                    aria-label={`${doc.label}: ${status}`}
                                                                    title={`${doc.label}: ${status}`}
                                                                    className={`px-2.5 py-1.5 rounded-md text-[10px] font-bold flex items-center gap-1.5 transition border ${
                                                                        required && !opened
                                                                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300 ring-1 ring-rose-200'
                                                                            : opened
                                                                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                                                                : missing
                                                                                    ? 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                                                                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                                                                    }`}
                                                                >
                                                                    <FileText className="w-3 h-3 text-[#E00D42]" />
                                                                    <span>{doc.label}</span>
                                                                    {required && !opened && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />}
                                                                    {opened && <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </td>

                                                {/* Status */}
                                                <td className="py-3.5 px-4 font-sans">
                                                    {['approved', 'verified'].includes(applicant.kyc_status || '') ? (
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                            APPROVED
                                                        </span>
                                                    ) : applicant.kyc_status === 'rejected' ? (
                                                        <div className="space-y-0.5">
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                                                REJECTED
                                                            </span>
                                                            {applicant.kyc_feedback && (
                                                                <p className="text-[10px] text-rose-600 truncate max-w-[140px]" title={applicant.kyc_feedback}>
                                                                    {applicant.kyc_feedback}
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 animate-pulse">
                                                            PENDING
                                                        </span>
                                                    )}
                                                </td>

                                                {/* Actions */}
                                                <td className="py-3.5 px-4 text-right font-sans">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button
                                                            onClick={() => openInspector(applicant)}
                                                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md font-bold text-[11px] flex items-center gap-1 transition"
                                                            title="Inspect Submitted Documents"
                                                        >
                                                            <Eye className="w-3.5 h-3.5" />
                                                            <span className="hidden sm:inline">Inspect</span>
                                                        </button>

                                                        {applicant.kyc_status === 'pending_approval' && (
                                                            <button
                                                                onClick={() => openRejectModal(applicant)}
                                                                className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-md font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                                                                title="Reject with Feedback"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                                <span className="hidden sm:inline">Reject</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {applicants.links && applicants.links.length > 3 && (
                        <div className="p-4 border-t border-slate-100 flex items-center justify-between font-sans text-xs">
                            <span className="text-slate-500">
                                Showing {applicants.data.length} of {applicants.total} applicants
                            </span>
                            <div className="flex items-center gap-1">
                                {applicants.links.map((link, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => link.url && router.get(link.url)}
                                        disabled={!link.url}
                                        className={`px-3 py-1 rounded-md transition ${
                                            link.active
                                                ? 'bg-brand-50 text-brand-700 font-bold'
                                                : link.url
                                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                                : 'text-slate-300 cursor-not-allowed'
                                        }`}
                                        dangerouslySetInnerHTML={{ __html: link.label }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* 4. High-Resolution Document Inspection Modal (Portaled to root) */}
            {inspectingApplicant && (
                <Dialog open onClose={closeInspector} className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-fade-in font-sans">
                    <DialogPanel className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
                        {/* Modal Header */}
                        <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-[#E00D42]">
                                    <Eye className="w-4 h-4" />
                                </div>
                                <div>
                                    <DialogTitle as="h3" className="font-bold text-sm">KYC Document Inspector</DialogTitle>
                                    <p className="text-xs text-slate-400">
                                        {inspectingApplicant.name} • {inspectingApplicant.email} ({inspectingApplicant.role.toUpperCase()})
                                    </p>
                                </div>
                            </div>

                            <button
                                onClick={closeInspector}
                                disabled={decisionProcessing}
                                type="button"
                                aria-label="Close KYC document inspector"
                                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Document Tabs */}
                        <div className="flex items-center gap-2 p-3 bg-slate-100 border-b border-slate-200 shrink-0 text-xs font-semibold">
                            {getAvailableDocs(inspectingApplicant).map((document) => {
                                const required = inspectingApplicant.required_documents.includes(document.key);
                                const opened = wasEvidenceOpened(inspectingApplicant, document.key);
                                return (
                                    <button
                                        key={document.key}
                                        type="button"
                                        onClick={() => setActiveDocTab(document.key)}
                                        aria-pressed={activeDocTab === document.key}
                                        aria-label={`${document.label}${required ? opened ? ', required evidence opened' : ', required evidence needs review' : ''}`}
                                        className={`px-3 py-2 rounded-lg border transition flex items-center gap-1.5 ${
                                            required && !opened
                                                ? 'border-rose-400 bg-rose-50 text-rose-800 ring-1 ring-rose-200'
                                                : opened
                                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                                    : 'border-slate-300 bg-white text-slate-700 hover:text-slate-900'
                                        }`}
                                    >
                                        <FileText className="w-3.5 h-3.5 text-[#E00D42]" />
                                        <span>{document.label}</span>
                                        {required && !opened && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-rose-600 animate-pulse" />}
                                        {opened && <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Modal Body: Document Preview */}
                        <div className="flex-1 overflow-y-auto p-4 bg-slate-50 space-y-4">
                            {renderDocumentPreview(
                                getDocPath(inspectingApplicant, activeDocTab),
                                getAvailableDocs(inspectingApplicant).find(document => document.key === activeDocTab)?.label ?? 'Applicant',
                                () => recordOpenedEvidence(inspectingApplicant.id, activeDocTab),
                                () => setReviewError('This private document could not be opened. Reload the queue or ask the applicant to resubmit it.'),
                            )}
                            {inspectingApplicant.required_documents.includes(activeDocTab) && (
                                <p role="status" aria-live="polite" className={`text-xs font-semibold ${wasEvidenceOpened(inspectingApplicant, activeDocTab) ? 'text-emerald-700' : 'text-rose-700'}`}>
                                    {wasEvidenceOpened(inspectingApplicant, activeDocTab)
                                        ? `${getAvailableDocs(inspectingApplicant).find(document => document.key === activeDocTab)?.label ?? 'Required document'} opened in the secure review panel.`
                                        : 'Required evidence: open this document here to record its secure review. The full-resolution link is optional.'}
                                </p>
                            )}

                            {/* Applicant Metadata Box */}
                            <div className="p-3 bg-white border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div>
                                    <span className="text-[10px] text-slate-600 block uppercase font-medium">Name</span>
                                    <span className="font-semibold text-slate-900">{inspectingApplicant.name}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-slate-600 block uppercase font-medium">Contact Phone</span>
                                    <span className="font-semibold text-slate-900">{inspectingApplicant.phone || 'N/A'}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-slate-600 block uppercase font-medium">Address / Hub</span>
                                    <span className="font-semibold text-slate-900 truncate block">{inspectingApplicant.address || 'Not provided'}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-slate-600 block uppercase font-medium">Current KYC Status</span>
                                    <span className="font-bold uppercase text-[#E00D42]">{inspectingApplicant.kyc_status}</span>
                                </div>
                            </div>
                            <p className="text-xs text-slate-600">Account activity: <strong>{inspectingApplicant.status}</strong>. Approval preserves separate account and profile restrictions and rider duty.</p>
                            <p className="text-xs text-slate-600">Birth date: {inspectingApplicant.birthday?.slice(0, 10) || 'Not provided'} · Age: {inspectingApplicant.review_age ?? 'Not available'} · City: {inspectingApplicant.city || 'Not provided'}</p>
                            {inspectingApplicant.shop && (
                                <div className="space-y-1 rounded-xl border border-slate-300 bg-white p-3 text-xs">
                                    <h4 className="font-semibold">Original shop: {inspectingApplicant.shop.name}</h4>
                                    <p>{inspectingApplicant.shop.address || 'Address not provided'} · {inspectingApplicant.shop.city || 'City not provided'} · {inspectingApplicant.shop.phone || 'Phone not provided'}</p>
                                    <p>Root category: {inspectingApplicant.shop_category?.name || 'Not provided'} · Shop activity: {inspectingApplicant.shop.status}</p>
                                    <p className={inspectingApplicant.shop_category?.eligible ? 'text-emerald-700' : 'text-amber-800'}>{inspectingApplicant.shop_category?.eligible ? 'Valid active master category for this application.' : 'Category requires correction before a new approval.'}</p>
                                </div>
                            )}
                            {inspectingApplicant.courier_profile && (
                                <div className="space-y-1 rounded-xl border border-slate-300 bg-white p-3 text-xs">
                                    <h4 className="font-semibold">Courier application</h4>
                                    <p>Vehicle: {inspectingApplicant.courier_profile.vehicle_type} · Plate: {inspectingApplicant.courier_profile.plate_number || 'Not provided'}</p>
                                    <p>License number: {inspectingApplicant.courier_profile.license_number || 'Not provided'} · Duty: {inspectingApplicant.courier_profile.is_available ? 'Available' : 'Off duty'}</p>
                                </div>
                            )}
                            {inspectingApplicant.logistics_company && (
                                <div className="space-y-1 rounded-xl border border-slate-300 bg-white p-3 text-xs">
                                    <h4 className="font-semibold">Company: {inspectingApplicant.logistics_company.name}</h4>
                                    <p>{inspectingApplicant.logistics_company.address || 'Address not provided'} · {inspectingApplicant.logistics_company.contact_phone || 'Phone not provided'} · {inspectingApplicant.logistics_company.contact_email || 'Email not provided'}</p>
                                    <p>Company activity: {inspectingApplicant.logistics_company.status} · {inspectingApplicant.logistics_company.is_active ? 'Enabled' : 'Restricted'}</p>
                                </div>
                            )}
                            <details open className="rounded-[12px] border border-slate-300 bg-white p-4">
                                <summary className="cursor-pointer font-semibold text-slate-900">Applicant name, application details and validation</summary>
                                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                                    {inspectingApplicant.application_details.fields.map(field => {
                                        const value = inspectingApplicant.application_details.values[field.key];
                                        return <div key={field.key}>
                                            <dt className="text-xs text-slate-600">{field.label}</dt>
                                            <dd className="break-words text-sm text-slate-900">{Array.isArray(value) ? value.join(', ') || 'Not provided' : value == null || value === '' ? 'Not provided' : String(value)}</dd>
                                            {Object.entries(inspectingApplicant.application_details.errors).filter(([key]) => key === field.key || key.startsWith(field.key + '.')).flatMap(([key, messages]) => messages.map((error, index) => <p key={`${key}-${index}`} className="mt-1 text-xs text-amber-800">{error}</p>))}
                                        </div>;
                                    })}
                                </dl>
                            </details>
                            {inspectingApplicant.review_issues.length > 0 && inspectingApplicant.kyc_status === 'pending_approval' && (
                                <ul className="list-disc space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-4 pl-7 text-xs text-amber-900">
                                    {inspectingApplicant.review_issues.map(issue => <li key={issue}>{issue}</li>)}
                                </ul>
                            )}
                            {inspectingApplicant.kyc_status === 'pending_approval' && (
                                <div className={`rounded-xl border p-3 ${requiredEvidenceOpened(inspectingApplicant) ? 'border-emerald-300 bg-emerald-50' : 'border-rose-300 bg-rose-50'}`}>
                                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-bold">
                                        <span className={requiredEvidenceOpened(inspectingApplicant) ? 'text-emerald-800' : 'text-rose-800'}>
                                            {requiredEvidenceOpened(inspectingApplicant) ? 'Required evidence opened' : 'Open each required document before approval'}
                                        </span>
                                        {inspectingApplicant.required_documents.map(document => {
                                            const item = getAvailableDocs(inspectingApplicant).find(candidate => candidate.key === document);
                                            const opened = wasEvidenceOpened(inspectingApplicant, document);
                                            return (
                                                <button
                                                    key={document}
                                                    type="button"
                                                    onClick={() => setActiveDocTab(document)}
                                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 ${opened ? 'border-emerald-300 bg-white text-emerald-800' : 'border-rose-300 bg-white text-rose-800'}`}
                                                >
                                                    {!opened && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-rose-600" />}
                                                    {opened && <Check className="h-3 w-3" aria-hidden="true" />}
                                                    {item?.label ?? document}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <label className={`flex items-start gap-2 text-xs ${requiredEvidenceOpened(inspectingApplicant) ? 'text-slate-800' : 'text-slate-500'}`}>
                                        <input
                                            type="checkbox"
                                            checked={evidenceConfirmed}
                                            disabled={!requiredEvidenceOpened(inspectingApplicant)}
                                            onChange={event => setEvidenceConfirmed(event.target.checked)}
                                            className="mt-0.5 rounded border-slate-300 text-[#E00D42] focus:ring-[#E00D42] disabled:opacity-50"
                                        />
                                        <span>I inspected every required document and the application details. Approval records this submission only.</span>
                                    </label>
                                </div>
                            )}
                            {reviewError && <p role="alert" className="text-xs text-rose-700">{reviewError}</p>}
                            <section className="space-y-2 text-xs">
                                <h4 className="font-semibold text-slate-900">Decision history</h4>
                                {inspectingApplicant.decision_history.length === 0 && <p className="text-slate-500">No recorded review decisions. Legacy approval does not create a historical review record.</p>}
                                {inspectingApplicant.decision_history.map(decision => (
                                    <div key={decision.id} className="space-y-2 rounded-xl border border-slate-300 bg-white p-3">
                                        <p className="font-semibold">{decision.decision} by {decision.reviewer}</p>
                                        <p className="text-slate-500">{new Date(decision.reviewed_at).toLocaleString('en-PH')} · Account activity: {decision.account_status}</p>
                                        {decision.reason && <p>{decision.reason}</p>}
                                        <div className="flex flex-wrap gap-3">
                                            {Object.entries(decision.documents).filter(([, link]) => link).map(([field, link]) => (
                                                <a key={field} href={link!} target="_blank" rel="noreferrer" className="font-medium text-[#E00D42] underline">Reviewed {field.replace('_document_path', '').replace('_path', '').replaceAll('_', ' ')}</a>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </section>
                        </div>

                        {/* Modal Footer Controls */}
                        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={closeInspector}
                                disabled={decisionProcessing}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
                            >
                                Close
                            </button>

                            {inspectingApplicant.kyc_status === 'pending_approval' && <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => openRejectModal(inspectingApplicant)}
                                    disabled={decisionProcessing}
                                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                    <span>Reject with Reason</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleApprove(inspectingApplicant)}
                                    disabled={decisionProcessing || !evidenceConfirmed || !requiredEvidenceOpened(inspectingApplicant) || inspectingApplicant.review_issues.length > 0}
                                    className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Check className="w-4 h-4" />
                                    <span>{approvalProcessing ? 'Recording...' : 'Approve Submission'}</span>
                                </button>
                            </div>}
                        </div>
                    </DialogPanel>
                    {rejectionDialog}
                </Dialog>
            )}
            {!inspectingApplicant && rejectionDialog}
        </DashboardLayout>
    );
}
