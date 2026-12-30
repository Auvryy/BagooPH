<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\HandlesVoucherCampaignWrites;
use App\Models\Voucher;
use App\Services\Vouchers\VoucherCampaignService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class VoucherCampaignController extends Controller
{
    use HandlesVoucherCampaignWrites;

    public function index(Request $request, VoucherCampaignService $campaigns): Response
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'max:32'],
            'issuer' => ['nullable', 'in:all,platform,shop'],
        ]);

        return Inertia::render('Admin/Vouchers', [
            ...$campaigns->listing($request->user(), null, $filters),
            'filters' => [
                'search' => $filters['search'] ?? '',
                'status' => $filters['status'] ?? 'all',
                'issuer' => $filters['issuer'] ?? 'all',
            ],
        ]);
    }

    public function show(Request $request, Voucher $voucher, VoucherCampaignService $campaigns): Response
    {
        return Inertia::render('Admin/VoucherHistory', [...$campaigns->detail($request->user(), $voucher),
            'backUrl' => $request->is('admin/*') ? '/admin/vouchers' : '/vouchers']);
    }

    public function store(Request $request, VoucherCampaignService $campaigns): RedirectResponse
    {
        return $this->campaignWrite($request, function () use ($request, $campaigns) {
            if ($request->boolean('publish_after_save')) {
                $campaigns->saveDraftAndPublish($request->user(), $request->all());

                return back()->with('success', 'Bagoo voucher published with its terms, funding and history recorded.');
            }
            $campaigns->saveDraft($request->user(), $request->all());

            return back()->with('success', 'Bagoo-funded draft saved. Review its spending ceiling before publishing.');
        });
    }

    public function update(Request $request, Voucher $voucher, VoucherCampaignService $campaigns): RedirectResponse
    {
        return $this->campaignWrite($request, function () use ($request, $voucher, $campaigns) {
            if ($request->boolean('publish_after_save')) {
                $campaigns->saveDraftAndPublish($request->user(), $request->all(), $voucher);

                return back()->with('success', 'Revised Bagoo voucher terms are published with their full history retained.');
            }
            $campaigns->saveDraft($request->user(), $request->all(), $voucher);

            return back()->with('success', 'New Bagoo draft terms saved; previous terms stay recorded.');
        });
    }

    public function action(Request $request, Voucher $voucher, VoucherCampaignService $campaigns): RedirectResponse
    {
        return $this->campaignWrite($request, function () use ($request, $voucher, $campaigns) {
            $campaigns->act($request->user(), $voucher, $request->all());

            return back()->with('success', 'Campaign decision recorded with its original history.');
        });
    }
}
