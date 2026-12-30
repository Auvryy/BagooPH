<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Shop;
use App\Rules\ApplicationText;
use App\Services\ShopReviewService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class AdminShopReviewController extends Controller
{
    public function index(Request $request, ShopReviewService $reviews): Response
    {
        abort_unless($request->user()->isAdmin() && $request->user()->canAccessPortal(), 403);
        $filters = $request->validate(['status' => 'nullable|in:all,legacy,pending_approval,approved,rejected', 'search' => 'nullable|string|max:100']);
        $status = $filters['status'] ?? 'pending_approval';
        $shops = Shop::with(['user', 'rootCategory'])->when($status !== 'all', function ($query) use ($status) {
            $status === 'legacy' ? $query->whereNull('review_status') : $query->where('review_status', $status);
        })->when($filters['search'] ?? '', fn ($query, $search) => $query->where(fn ($q) => $q->whereLike('name', '%'.$search.'%')
            ->orWhereHas('user', fn ($owner) => $owner->whereLike('email', '%'.$search.'%'))))
            ->orderByDesc('review_submitted_at')->orderByDesc('id')->paginate(15)->withQueryString();
        $shops->through(fn ($shop) => $reviews->presentation($shop));

        return Inertia::render('Admin/ShopReviews', ['shops' => $shops, 'filters' => ['status' => $status, 'search' => $filters['search'] ?? '']]);
    }

    public function approve(Request $request, Shop $shop, ShopReviewService $reviews): RedirectResponse
    {
        $data = $request->validate(['review_token' => 'required|string|regex:/\A[a-f0-9]{64}\z/', 'evidence_confirmed' => 'required|accepted']);
        $reviews->decide($request, $shop, 'approved', $data);

        return back()->with('success', 'Shop approval recorded. Independent account and shop restrictions remain in effect.');
    }

    public function reject(Request $request, Shop $shop, ShopReviewService $reviews): RedirectResponse
    {
        if (is_string($request->input('reason'))) {
            $request->merge(['reason' => trim(\Normalizer::normalize($request->input('reason'), \Normalizer::FORM_KC), ' ')]);
        }
        $data = $request->validate(['review_token' => 'required|string|regex:/\A[a-f0-9]{64}\z/',
            'reason' => ['bail', 'required', 'string', new ApplicationText('notes', 5, 1000)]]);
        $reviews->decide($request, $shop, 'rejected', $data);

        return back()->with('success', 'Shop rejection recorded with feedback.');
    }

    public function bulk(Request $request, ShopReviewService $reviews): JsonResponse
    {
        abort_unless($request->user()?->isAdmin() && $request->user()->canAccessPortal(), 403);
        if (is_string($request->input('reason'))) {
            $request->merge(['reason' => trim(\Normalizer::normalize($request->input('reason'), \Normalizer::FORM_KC), ' ')]);
        }
        $validated = $request->validate([
            'action' => 'required|in:approved,rejected',
            'reason' => ['exclude_unless:action,rejected', 'bail', 'required', 'string', new ApplicationText('notes', 5, 1000)],
            'evidence_confirmed' => 'exclude_unless:action,approved|required|accepted',
            'items' => 'required|array|min:1|max:50',
            'items.*.id' => 'required|integer|min:1|distinct',
            'items.*.review_token' => 'required|string|regex:/\A[a-f0-9]{64}\z/',
            'status' => 'prohibited', 'review_status' => 'prohibited', 'reviewer_id' => 'prohibited',
            'review_decision_id' => 'prohibited', 'user_id' => 'prohibited',
        ]);

        $shops = Shop::whereIn('id', array_column($validated['items'], 'id'))->get()->keyBy('id');
        $results = [];
        $succeeded = 0;
        $conflicts = 0;
        $failed = 0;

        foreach ($validated['items'] as $item) {
            $id = (int) $item['id'];
            $shop = $shops->get($id);
            if (! $shop) {
                $failed++;
                $results[] = ['id' => $id, 'name' => null, 'status' => 'failed', 'code' => 404, 'message' => 'Shop was not found.'];
                continue;
            }

            $payload = ['review_token' => $item['review_token']];
            if ($validated['action'] === 'approved') {
                $payload['evidence_confirmed'] = true;
            } else {
                $payload['reason'] = $validated['reason'];
            }

            try {
                $decision = $reviews->decide($request, $shop, $validated['action'], $payload);
                $succeeded++;
                $results[] = [
                    'id' => $id,
                    'name' => $shop->name,
                    'status' => 'succeeded',
                    'decision_id' => $decision->id,
                    'message' => $validated['action'] === 'approved' ? 'Shop approval recorded.' : 'Shop rejection recorded with feedback.',
                ];
            } catch (ValidationException $exception) {
                $failed++;
                $results[] = ['id' => $id, 'name' => $shop->name, 'status' => 'failed', 'code' => 422, 'message' => implode(' ', $exception->validator->errors()->all())];
            } catch (HttpExceptionInterface $exception) {
                $code = $exception->getStatusCode();
                if ($code === 403) {
                    $freshActor = $request->user()->fresh();
                    if (! $freshActor?->isAdmin() || ! $freshActor->canAccessPortal()) {
                        throw $exception;
                    }
                    $failed++;
                    $results[] = ['id' => $id, 'name' => $shop->name, 'status' => 'failed', 'code' => 403, 'message' => 'This shop cannot be reviewed here.'];
                    continue;
                }
                if ($code === 409) {
                    $conflicts++;
                    $results[] = ['id' => $id, 'name' => $shop->name, 'status' => 'conflict', 'code' => 409, 'message' => $exception->getMessage()];
                } else {
                    $failed++;
                    $results[] = ['id' => $id, 'name' => $shop->name, 'status' => 'failed', 'code' => $code, 'message' => $exception->getMessage()];
                }
            }
        }

        $status = $succeeded > 0 ? 200 : ($conflicts > 0 ? 409 : 422);
        $label = $validated['action'] === 'approved' ? 'approved' : 'rejected';
        $message = $failed + $conflicts === 0
            ? "{$succeeded} shop".($succeeded === 1 ? '' : 's')." {$label}."
            : "{$succeeded} succeeded, {$conflicts} conflict".($conflicts === 1 ? '' : 's').", {$failed} failed.";

        return response()->json([
            'message' => $message,
            'succeeded_count' => $succeeded,
            'conflict_count' => $conflicts,
            'failed_count' => $failed,
            'results' => $results,
        ], $status);
    }
}
