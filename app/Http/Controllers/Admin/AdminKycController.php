<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Rules\ApplicationText;
use App\Services\KycDecisionService;
use App\Services\VerificationDocumentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class AdminKycController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user()?->isAdmin() && $request->user()->status === 'active', 403);
        $status = $request->input('status', 'pending_approval');
        $role = $request->input('role', 'all');
        $search = $request->input('search');

        $query = User::with(['shop' => fn ($query) => $query->orderBy('id')->with('rootCategory'), 'courierProfile', 'logisticsCompany'])->whereIn('role', ['buyer', 'seller', 'courier', 'logistics']);

        if ($status !== 'all') {
            $query->whereIn('kyc_status', $status === 'approved' ? User::APPROVED_KYC_STATUSES : [$status]);
        }

        if ($role !== 'all') {
            $query->where('role', $role);
        }

        if (! empty($search)) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        $applicants = $query->latest('kyc_submitted_at')->paginate(15)->withQueryString();
        $applicants->through(fn (User $user) => [...$user->toArray(), ...app(VerificationDocumentService::class)->links($user), ...app(KycDecisionService::class)->presentation($user)]);

        $stats = [
            'pending_count' => User::whereIn('role', ['buyer', 'seller', 'courier', 'logistics'])->where('kyc_status', 'pending_approval')->count(),
            'approved_count' => User::whereIn('role', ['buyer', 'seller', 'courier', 'logistics'])->whereIn('kyc_status', User::APPROVED_KYC_STATUSES)->count(),
            'rejected_count' => User::whereIn('role', ['buyer', 'seller', 'courier', 'logistics'])->where('kyc_status', 'rejected')->count(),
            'total_count' => User::whereIn('role', ['buyer', 'seller', 'courier', 'logistics'])->count(),
            'pending_sellers' => User::where('role', 'seller')->where('kyc_status', 'pending_approval')->count(),
            'pending_couriers' => User::where('role', 'courier')->where('kyc_status', 'pending_approval')->count(),
            'pending_logistics' => User::where('role', 'logistics')->where('kyc_status', 'pending_approval')->count(),
            'pending_buyers' => User::where('role', 'buyer')->where('kyc_status', 'pending_approval')->count(),
        ];

        return Inertia::render('Admin/KycQueue', [
            'applicants' => $applicants,
            'filters' => [
                'status' => $status,
                'role' => $role,
                'search' => $search ?? '',
            ],
            'stats' => $stats,
        ]);
    }

    public function approve(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin() && $request->user()->status === 'active', 403);
        $validated = $request->validate([
            'review_token' => 'required|string|regex:/\A[a-f0-9]{64}\z/',
            'evidence_confirmed' => 'required|accepted',
        ]);
        app(KycDecisionService::class)->decide($request, $user, 'approved', $validated);

        return back()->with('success', 'Approval recorded. Independent account and profile restrictions remain in effect.');
    }

    public function reject(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin() && $request->user()->status === 'active', 403);
        if (is_string($request->input('reason'))) {
            $request->merge(['reason' => trim(\Normalizer::normalize($request->input('reason'), \Normalizer::FORM_KC), ' ')]);
        }
        $validated = $request->validate([
            'review_token' => 'required|string|regex:/\A[a-f0-9]{64}\z/',
            'reason' => ['bail', 'required', 'string', new ApplicationText('notes', 5, 1000)],
        ]);
        app(KycDecisionService::class)->decide($request, $user, 'rejected', $validated);

        return back()->with('success', "Applicant {$user->name} has been rejected with feedback.");
    }

    public function bulk(Request $request, KycDecisionService $kyc): JsonResponse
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
            'status' => 'prohibited', 'kyc_status' => 'prohibited', 'role' => 'prohibited', 'reviewer_id' => 'prohibited',
        ]);

        $applicants = User::whereIn('id', array_column($validated['items'], 'id'))->get()->keyBy('id');
        $results = [];
        $succeeded = 0;
        $conflicts = 0;
        $failed = 0;

        foreach ($validated['items'] as $item) {
            $id = (int) $item['id'];
            $subject = $applicants->get($id);
            if (! $subject) {
                $failed++;
                $results[] = ['id' => $id, 'name' => null, 'status' => 'failed', 'code' => 404, 'message' => 'Applicant account was not found.'];
                continue;
            }

            $payload = ['review_token' => $item['review_token']];
            if ($validated['action'] === 'approved') {
                $payload['evidence_confirmed'] = true;
            } else {
                $payload['reason'] = $validated['reason'];
            }

            try {
                $decision = $kyc->decide($request, $subject, $validated['action'], $payload);
                $succeeded++;
                $results[] = [
                    'id' => $id,
                    'name' => $subject->name,
                    'status' => 'succeeded',
                    'decision_id' => $decision->id,
                    'message' => $validated['action'] === 'approved' ? 'Approval recorded.' : 'Rejection recorded with feedback.',
                ];
            } catch (ValidationException $exception) {
                $failed++;
                $results[] = ['id' => $id, 'name' => $subject->name, 'status' => 'failed', 'code' => 422, 'message' => implode(' ', $exception->validator->errors()->all())];
            } catch (HttpExceptionInterface $exception) {
                $code = $exception->getStatusCode();
                if ($code === 403) {
                    $freshActor = $request->user()->fresh();
                    if (! $freshActor?->isAdmin() || ! $freshActor->canAccessPortal()) {
                        throw $exception;
                    }
                    $failed++;
                    $results[] = ['id' => $id, 'name' => $subject->name, 'status' => 'failed', 'code' => 403, 'message' => 'This account cannot be reviewed in the KYC queue.'];
                    continue;
                }
                if ($code === 409) {
                    $conflicts++;
                    $results[] = ['id' => $id, 'name' => $subject->name, 'status' => 'conflict', 'code' => 409, 'message' => $exception->getMessage()];
                } else {
                    $failed++;
                    $results[] = ['id' => $id, 'name' => $subject->name, 'status' => 'failed', 'code' => $code, 'message' => $exception->getMessage()];
                }
            }
        }

        $status = $succeeded > 0 ? 200 : ($conflicts > 0 ? 409 : 422);
        $label = $validated['action'] === 'approved' ? 'approved' : 'rejected';
        $message = $failed + $conflicts === 0
            ? "{$succeeded} applicant".($succeeded === 1 ? '' : 's')." {$label}."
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
