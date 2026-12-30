import React from 'react';
import { AlertTriangle, CheckCircle2, X, XCircle } from 'lucide-react';

export interface BulkItemResult {
    id: number;
    name: string | null;
    status: 'succeeded' | 'conflict' | 'failed';
    decision_id?: number;
    code?: number;
    message: string;
}

export interface BulkDecisionSummary {
    message: string;
    succeeded_count: number;
    conflict_count: number;
    failed_count: number;
    results: BulkItemResult[];
}

interface Props {
    summary: BulkDecisionSummary;
    onDismiss: () => void;
    itemLabel?: string;
}

export default function BulkDecisionResults({ summary, onDismiss, itemLabel = 'Item' }: Props) {
    const hasIssues = summary.conflict_count > 0 || summary.failed_count > 0;
    const toneClasses = hasIssues
        ? summary.succeeded_count > 0
            ? 'border-amber-300 bg-amber-50 text-amber-950'
            : 'border-rose-300 bg-rose-50 text-rose-950'
        : 'border-emerald-300 bg-emerald-50 text-emerald-950';

    return (
        <div role="status" aria-live="polite" className={`mb-4 rounded-xl border p-4 text-sm ${toneClasses}`}>
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                    {hasIssues ? (
                        summary.succeeded_count > 0 ? (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                        ) : (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                        )
                    ) : (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                        <p className="font-semibold">{summary.message}</p>
                        <p className="mt-0.5 text-xs opacity-90">
                            {summary.succeeded_count} succeeded · {summary.conflict_count} conflict{summary.conflict_count === 1 ? '' : 's'} · {summary.failed_count} failed
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Dismiss bulk result summary"
                    className="rounded-lg p-1 opacity-75 hover:opacity-100 cursor-pointer"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
            {summary.results.length > 0 && hasIssues && (
                <ul className="mt-3 max-h-48 space-y-1.5 overflow-y-auto border-t border-current/15 pt-3 text-xs">
                    {summary.results
                        .filter(item => item.status !== 'succeeded')
                        .map(item => (
                            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                                <span className="font-semibold break-words">
                                    {item.name ?? `${itemLabel} #${item.id}`}
                                    {item.status === 'conflict' ? ' (conflict)' : ' (failed)'}
                                </span>
                                <span className="opacity-90 break-words">{item.message}</span>
                            </li>
                        ))}
                </ul>
            )}
        </div>
    );
}
