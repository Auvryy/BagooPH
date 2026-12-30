<?php

namespace App\Http\Controllers\Courier;

use App\Http\Controllers\Controller;
use App\Models\Delivery;
use App\Models\DeliveryAttempt;
use App\Models\DeliveryCheckpoint;
use App\Models\LogisticsHub;
use App\Models\LogisticsManifest;
use App\Models\User;
use App\Rules\ApplicationText;
use App\Services\AccountSettingsService;
use App\Services\Courier\CourierMessagingService;
use App\Services\Courier\CourierOperationsService;
use App\Services\Courier\CourierOutcomeService;
use App\Services\Courier\CourierProofService;
use App\Services\Courier\RiderCashService;
use App\Services\Courier\RiderShiftService;
use App\Services\Courier\RiderTaskService;
use App\Services\Finance\CodCashService;
use App\Services\Finance\CodMoney;
use App\Services\Finance\LogisticsEarningsService;
use App\Services\IdentityCorrectionService;
use App\Services\Logistics\DeliveryRecoveryService;
use App\Services\Logistics\HandoverHoldService;
use App\Services\Logistics\LogisticsEligibilityService;
use App\Services\Logistics\OrderStateMachineService;
use App\Services\Logistics\RiderCompanyRequestService;
use App\Services\Logistics\WaybillScanInputService;
use App\Services\Orders\OrderTrackingService;
use App\Services\ProfileInputService;
use DomainException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class CourierDeliveryController extends Controller
{
    public function __construct(
        private readonly CourierOperationsService $operations,
        private readonly CourierMessagingService $messaging,
    ) {}

    public function index(Request $request): Response|RedirectResponse
    {
        // Riders collect cash on delivery, which needs a verified email; send them to verify it instead of a blank refusal.
        if (! $request->user()->hasVerifiedEmail()) {
            return redirect()->route('verification.notice');
        }
        $user = $request->user()->load([
            'courierProfile.company',
            'courierProfile.hub',
            'courierProfile.vehicle',
        ]);
        $work = null;
        $workPayload = function () use ($user, &$work): array {
            return $work ??= $this->dashboardPayload($user);
        };

        return Inertia::render('Courier/Deliveries', [
            'recoveryRequestToken' => fn () => (string) Str::uuid(),
            'scope' => $this->scopePayload($user->courierProfile),
            'isOnline' => (bool) $user->courierProfile?->is_available,
            'stats' => fn () => $workPayload()['stats'],
            'queues' => fn () => $workPayload()['queues'],
            'cashSummary' => function () use ($user): array {
                $held = app(RiderCashService::class)->heldCashCents($user);

                return [
                    'held_cents' => $held,
                    'max_float_cents' => RiderCashService::MAX_UNREMITTED_CASH_CENTS,
                    'warning_float_cents' => RiderCashService::WARNING_UNREMITTED_CASH_CENTS,
                    'is_locked' => $held >= RiderCashService::MAX_UNREMITTED_CASH_CENTS,
                    'is_warning' => $held >= RiderCashService::WARNING_UNREMITTED_CASH_CENTS,
                ];
            },
        ]);
    }

    public function navigation(Request $request): Response
    {
        $user = $request->user()->load([
            'courierProfile.company',
            'courierProfile.hub',
            'courierProfile.vehicle',
        ]);
        $work = null;
        $workPayload = function () use ($user, &$work): array {
            return $work ??= $this->dashboardPayload($user);
        };

        return Inertia::render('Courier/Navigation', [
            'recoveryRequestToken' => fn () => (string) Str::uuid(),
            'scope' => $this->scopePayload($user->courierProfile),
            'isOnline' => (bool) $user->courierProfile?->is_available,
            'stats' => fn () => $workPayload()['stats'],
            'queues' => fn () => $workPayload()['queues'],
            'cashSummary' => function () use ($user): array {
                $held = app(RiderCashService::class)->heldCashCents($user);

                return [
                    'held_cents' => $held,
                    'max_float_cents' => RiderCashService::MAX_UNREMITTED_CASH_CENTS,
                    'warning_float_cents' => RiderCashService::WARNING_UNREMITTED_CASH_CENTS,
                    'is_locked' => $held >= RiderCashService::MAX_UNREMITTED_CASH_CENTS,
                    'is_warning' => $held >= RiderCashService::WARNING_UNREMITTED_CASH_CENTS,
                ];
            },
        ]);
    }

    public function navigationStop(Request $request, string $reference, RiderTaskService $tasks): JsonResponse
    {
        try {
            [$parcel, $phase] = $tasks->task($request->user(), $reference);
        } catch (ModelNotFoundException|NotFoundHttpException) {
            return response()->json(['message' => 'No active assigned stop was found for that waybill.'], 404)
                ->header('Cache-Control', 'private, no-store');
        }
        $task = $tasks->resource($parcel, $phase, $request->user());
        abort_if($task['handover_hold'], 409, 'Follow the current handover recovery instruction.');
        $stop = $task['stop'];
        if (in_array($stop['kind'], ['origin_hub', 'buyer'], true) || $parcel->status === 'delivery_failed') {
            abort_unless($task['custody']['held_by_me'], 409, 'Refresh this task before navigating.');
        }
        abort_if($stop['latitude'] === null || $stop['longitude'] === null, 422, 'This stop has no saved map pin.');

        return response()->json(['data' => ['task_id' => $task['id'], 'kind' => $stop['kind'],
            'latitude' => $stop['latitude'], 'longitude' => $stop['longitude']]])->header('Cache-Control', 'private, no-store');
    }

    private function dashboardPayload(User $user): array
    {
        $profile = $user->courierProfile;

        $availableJobs = collect();
        $pickupTasks = collect();
        $finalMileTasks = collect();
        $recentActivity = collect();
        $completedToday = 0;
        $todayStart = today('Asia/Manila')->utc();
        $todayEnd = $todayStart->copy()->addDay();

        if ($profile?->logistics_company_id && $profile->assigned_hub_id) {
            $availableJobs = $this->operations->queue($user, 'available')->get();
            $pickupTasks = $this->operations->queue($user, 'pickup')->get();
            $finalMileTasks = $this->operations->queue($user, 'final_mile')->get();

            $recentActivity = Delivery::query()
                ->where('assigned_rider_id', $user->id)
                ->where('logistics_company_id', $profile->logistics_company_id)
                ->where('destination_bayan_hub_id', $profile->assigned_hub_id)
                ->whereRaw('deliveries.status = ?', [OrderStateMachineService::STATUS_DELIVERED])
                ->with(['order', 'destinationBayanHub'])
                ->latest('delivered_at')
                ->limit(10)
                ->get();

            $completedToday = Delivery::query()
                ->where('assigned_rider_id', $user->id)
                ->where('logistics_company_id', $profile->logistics_company_id)
                ->where('destination_bayan_hub_id', $profile->assigned_hub_id)
                ->whereRaw('deliveries.status = ?', [OrderStateMachineService::STATUS_DELIVERED])
                ->where('delivered_at', '>=', $todayStart)
                ->where('delivered_at', '<', $todayEnd)
                ->count();
        }

        $parcels = new Collection([...$availableJobs, ...$pickupTasks, ...$finalMileTasks]);
        $parcels->loadMissing(['order.items.product:id,name', ...array_map(fn ($relation) => substr($relation, strlen('delivery.')), OrderTrackingService::relations(history: false))]);

        $assignedManifests = LogisticsManifest::query()
            ->where('driver_id', $user->id)
            ->when($profile?->logistics_company_id, fn ($q, $companyId) => $q->where('logistics_company_id', $companyId))
            ->whereNotIn('status', ['closed', 'cancelled'])
            ->with(['sourceHub:id,name', 'destinationHub:id,name'])
            ->withCount('parcels')
            ->latest('id')
            ->limit(20)
            ->get()
            ->map(fn (LogisticsManifest $manifest) => [
                'id' => $manifest->id,
                'reference' => $manifest->reference,
                'status' => $manifest->status,
                'sourceHub' => $manifest->sourceHub?->name,
                'destinationHub' => $manifest->destinationHub?->name,
                'parcelCount' => (int) ($manifest->parcels_count ?? 0),
            ])
            ->values();

        return [
            'assignedManifests' => $assignedManifests,
            'stats' => [
                'availablePickups' => $availableJobs->count(),
                'activePickups' => $pickupTasks->count(),
                'activePickupLimit' => Delivery::MAX_ACTIVE_PICKUPS_PER_RIDER,
                'finalMileTasks' => $finalMileTasks->count(),
                'completedToday' => $completedToday,
            ],
            'queues' => [
                'availablePickups' => $availableJobs->map(fn (Delivery $delivery) => $this->pickupPayload($delivery, true, $user))->values(),
                'pickupTasks' => $pickupTasks->map(fn (Delivery $delivery) => $this->pickupPayload($delivery, false, $user))->values(),
                'finalMileTasks' => $finalMileTasks->map(fn (Delivery $delivery) => $this->finalMilePayload($delivery, $user))->values(),
                'recentActivity' => $recentActivity->map(fn (Delivery $delivery) => $this->activityPayload($delivery))->values(),
            ],
        ];
    }

    public function claim(Request $request, Delivery $delivery): RedirectResponse
    {
        try {
            $claimed = $this->operations->claimPickup(
                $request->user()->load('courierProfile'),
                $delivery
            );
        } catch (DomainException $exception) {
            return back()->with('error', $exception->getMessage());
        }

        return back()->with('success', "Pickup {$claimed->tracking_number} claimed. Proceed to the merchant store.");
    }

    private function reportFailure(Request $request, Delivery $delivery): RedirectResponse
    {
        $inputs = app(WaybillScanInputService::class);
        $request->merge($inputs->normalize(['barcode' => $request->input('barcode'), 'notes' => $request->input('courier_notes')]));
        $validated = $request->validate([
            'barcode' => $inputs->barcodeRules(), 'notes' => ['required', ...$inputs->notesRules(500)],
            'failure_reason' => ['required', Rule::in(array_keys(DeliveryRecoveryService::REASONS))],
            'location_name' => ['required', ...$inputs->notesRules(255)],
            'request_token' => ['required', 'uuid'], 'proof_image_file' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);
        $path = app(CourierProofService::class)->store($request->file('proof_image_file'), true);
        abort_unless(is_string($path), 503, 'The attempt proof could not be saved. Please retry.');
        try {
            app(DeliveryRecoveryService::class)->fail($delivery, $request->user(), [
                'barcode' => $validated['barcode'], 'reason' => $validated['failure_reason'], 'notes' => $validated['notes'],
                'request_token' => $validated['request_token'], 'proof_path' => $path,
                'location_name' => $validated['location_name'],
            ]);
            if (! DeliveryAttempt::where('delivery_id', $delivery->id)->where('proof_path', $path)->exists()) {
                Storage::disk('local')->delete($path);
            }
        } catch (DomainException $exception) {
            Storage::disk('local')->delete($path);

            return back()->with('error', $exception->getMessage());
        } catch (Throwable $exception) {
            Storage::disk('local')->delete($path);
            throw $exception;
        }

        return back()->with('success', 'Attempt recorded. Return the parcel to the destination Bayan Hub for its inbound scan.');
    }

    public function updateStatus(Request $request, Delivery $delivery): RedirectResponse
    {
        if ($request->input('status') === OrderStateMachineService::STATUS_DELIVERY_FAILED) {
            return $this->reportFailure($request, $delivery);
        }
        $inputs = app(WaybillScanInputService::class);
        $scanInput = $inputs->normalize(['barcode' => $request->input('barcode'), 'notes' => $request->input('courier_notes')]);
        $request->merge(['barcode' => $scanInput['barcode'], 'courier_notes' => $scanInput['notes']]);
        $cashRequired = $request->input('status') === 'delivered' && $delivery->order?->payment_method === 'cod';
        $validated = $request->validate([
            'status' => ['required', Rule::in([
                OrderStateMachineService::STATUS_PICKED_UP,
                OrderStateMachineService::STATUS_OUT_FOR_DELIVERY,
                OrderStateMachineService::STATUS_DELIVERED,
            ])],
            'barcode' => $inputs->barcodeRules(),
            'courier_notes' => $inputs->notesRules(500),
            'recipient_name' => [Rule::requiredIf($request->input('status') === 'delivered' && $request->input('recipient_relationship') !== 'buyer'), 'nullable', 'string', new ApplicationText('name', 2, 255)],
            'recipient_relationship' => [Rule::requiredIf($request->input('status') === 'delivered'), 'nullable', Rule::in(['buyer', 'household', 'authorized_recipient'])],
            'cash_received' => [Rule::requiredIf($cashRequired), 'nullable', 'string', 'regex:'.CodMoney::RULE],
            'change_given' => [Rule::requiredIf($cashRequired), 'nullable', 'string', 'regex:'.CodMoney::RULE],
            'cash_confirmed' => $cashRequired ? ['accepted'] : ['nullable', 'boolean'],
            'request_token' => [Rule::requiredIf($request->input('status') === 'delivered'), 'nullable', 'uuid'],
            ...app(CodCashService::class)->protectedFields(),
            'proof_image_file' => [
                Rule::requiredIf(
                    $request->input('status') === OrderStateMachineService::STATUS_DELIVERED
                    && $delivery->status !== OrderStateMachineService::STATUS_DELIVERED
                ),
                'nullable',
                'image',
                'max:5120',
            ],
        ]);

        if ($cashRequired) {
            $heldCents = app(RiderCashService::class)->heldCashCents($request->user());
            if ($heldCents >= RiderCashService::MAX_UNREMITTED_CASH_CENTS) {
                return back()->withErrors([
                    'status' => 'Cannot complete COD delivery: You have reached the ₱20,000 unremitted cash float limit. Please remit collected cash at a Bayan Hub before completing further Cash on Delivery orders.',
                ]);
            }
        }

        $rider = $request->user()->load('courierProfile');
        $targetStatus = $validated['status'];
        $courierNote = trim((string) ($validated['courier_notes'] ?? ''));
        $proofPath = null;
        $proofs = app(CourierProofService::class);

        $isIdempotentRetry = $delivery->status === $targetStatus
            && DeliveryCheckpoint::query()
                ->where('delivery_id', $delivery->id)
                ->where('checkpoint_type', $targetStatus)
                ->exists();

        if (! $isIdempotentRetry && $request->hasFile('proof_image_file')) {
            $proofPath = $proofs->store($request->file('proof_image_file'));
        }

        try {
            $updatedDelivery = app(CourierOutcomeService::class)->record(
                $rider, $delivery, $targetStatus, [
                    'rider_id' => $rider->id, 'barcode' => $validated['barcode'] ?? null,
                    'location_name' => $targetStatus === OrderStateMachineService::STATUS_PICKED_UP
                        ? ($delivery->pickup_store_name ?? 'Merchant store') : ($delivery->order->shipping_address ?? 'Buyer destination'),
                    'notes' => $courierNote !== '' ? $courierNote : null,
                    'proof_image' => $proofPath,
                    'proof_hash' => isset($validated['proof_image_file']) ? hash_file('sha256', $validated['proof_image_file']->getRealPath()) : null,
                    // Direct handover to the buyer: the name is optional and defaults to the order's recipient.
                    'recipient_name' => filled($validated['recipient_name'] ?? null) ? $validated['recipient_name']
                        : ($targetStatus === OrderStateMachineService::STATUS_DELIVERED ? ($delivery->order->recipient_name ?: $delivery->order->buyer?->name) : null),
                    'recipient_relationship' => $validated['recipient_relationship'] ?? null,
                    'cash_received' => $validated['cash_received'] ?? null, 'change_given' => $validated['change_given'] ?? null,
                    'cash_confirmed' => $validated['cash_confirmed'] ?? null, 'request_token' => $validated['request_token'] ?? null,
                ]
            );
            $proofs->discardUnused($proofPath);
        } catch (DomainException $exception) {
            if ($proofPath) {
                $proofs->discardUnused($proofPath);
            }

            return back()->with('error', $exception->getMessage());
        } catch (Throwable $exception) {
            if ($proofPath) {
                $proofs->discardUnused($proofPath);
            }

            throw $exception;
        }

        $message = match ($targetStatus) {
            OrderStateMachineService::STATUS_PICKED_UP => 'Pickup recorded. Deliver the parcel to the assigned Origin Bayan Hub.',
            OrderStateMachineService::STATUS_OUT_FOR_DELIVERY => 'Final-mile delivery started.',
            OrderStateMachineService::STATUS_DELIVERED => $delivery->order->logistics_flow_version >= 2
                ? 'Delivery verified and order completed. Hand over any collected COD separately.'
                : 'Delivery recorded. Buyer confirmation and any COD remittance remain separate.',
        };

        return back()->with('success', $message);
    }

    public function earnings(Request $request): Response
    {
        $user = $request->user()->load([
            'courierProfile.company',
            'courierProfile.hub',
        ]);
        $profile = $user->courierProfile;
        $completed = collect();

        if ($profile?->logistics_company_id && $profile->assigned_hub_id) {
            $completed = Delivery::query()
                ->where('assigned_rider_id', $user->id)
                ->where('logistics_company_id', $profile->logistics_company_id)
                ->where('destination_bayan_hub_id', $profile->assigned_hub_id)
                ->whereRaw('deliveries.status = ?', [OrderStateMachineService::STATUS_DELIVERED])
                ->with(['order', 'destinationBayanHub'])
                ->latest('delivered_at')
                ->get();

            $pickupQueue = $this->operations->queue($user, 'pickup')->get();
            $pickupQueue->loadMissing(['order.items.product:id,name', 'originBayanHub']);
            $carryingPickups = $pickupQueue
                ->filter(fn (Delivery $delivery) => $delivery->status === OrderStateMachineService::STATUS_PICKED_UP)
                ->map(fn (Delivery $delivery) => $this->pickupPayload($delivery, false, $user))
                ->values();
        } else {
            $carryingPickups = collect();
        }

        return Inertia::render('Courier/Earnings', [
            'earningsSummary' => app(LogisticsEarningsService::class)->summary($user),
            'shift' => app(RiderShiftService::class)->ledger($user),
            'earningEntries' => app(LogisticsEarningsService::class)->scoped($user)->with('order')->latest('earned_at')->limit(100)->get()->map(fn ($entry) => [
                'id' => $entry->id, 'order_number' => $entry->order->order_number, 'role' => $entry->role,
                'amount_cents' => (int) $entry->net_amount_cents, 'released' => $entry->released_at !== null,
                'virtual_only' => $entry->snapshot['virtual_only'],
                'source_reference' => $entry->snapshot['source_reference'] ?? null,
            ]),
            'scope' => $this->scopePayload($profile),
            'isOnline' => (bool) $profile?->is_available,
            'summary' => [
                'completedDeliveries' => $completed->count(),
                'completedToday' => $completed->filter(fn (Delivery $delivery) => $delivery->delivered_at
                    ?->copy()->timezone('Asia/Manila')->isSameDay(today('Asia/Manila')))->count(),
            ],
            'trips' => $completed->map(fn (Delivery $delivery) => $this->activityPayload($delivery))->values(),
            'carryingPickups' => $carryingPickups,
        ]);
    }

    public function messages(Request $request): Response
    {
        $user = $request->user()->load(['courierProfile.company', 'courierProfile.hub']);
        $selectedDeliveryId = $request->integer('delivery') ?: null;

        return Inertia::render('Courier/Messages', [
            'conversations' => $this->messaging->conversations($user),
            'currentUserId' => $user->id,
            'selectedDeliveryId' => $selectedDeliveryId,
            'selectedPhase' => in_array($request->query('phase'), ['pickup', 'final_mile'], true)
                ? $request->query('phase') : null,
            'scope' => $this->scopePayload($user->courierProfile),
            'isOnline' => (bool) $user->courierProfile?->is_available,
        ]);
    }

    public function sendMessage(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'delivery_id' => ['required', 'integer', 'exists:deliveries,id'],
            'message' => ['required', 'string', 'max:1000'],
            'phase' => ['sometimes', 'required', Rule::in(['pickup', 'final_mile'])],
        ]);

        try {
            $this->messaging->send(
                $request->user()->load('courierProfile'),
                Delivery::findOrFail($validated['delivery_id']),
                $validated['message'],
                $validated['phase'] ?? null,
            );
        } catch (DomainException $exception) {
            return back()->with('error', $exception->getMessage());
        }

        return back()->with('success', 'Message sent.');
    }

    public function acknowledgeMessages(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'delivery_id' => ['required', 'integer', 'exists:deliveries,id'],
            'phase' => ['required', Rule::in(['pickup', 'final_mile'])],
            'through_message_id' => ['required', 'integer', 'min:1'],
        ]);

        try {
            $this->messaging->acknowledge(
                $request->user()->load('courierProfile'),
                Delivery::findOrFail($validated['delivery_id']),
                $validated['phase'],
                $validated['through_message_id'],
            );
        } catch (DomainException $exception) {
            return response()->json(['message' => $exception->getMessage()], 403);
        }

        return response()->json(['acknowledged' => true]);
    }

    public function profile(Request $request): Response
    {
        $tab = $request->validate(['tab' => ['sometimes', 'in:information,edit,privacy,assignment,vehicle']])['tab'] ?? null;
        $user = $request->user()->load([
            'courierProfile.company',
            'courierProfile.hub',
            'courierProfile.vehicle',
        ]);
        $profile = $user->courierProfile;

        return Inertia::render('Courier/Profile', [
            ...app(AccountSettingsService::class)->presentation($user),
            'initialTab' => $request->is('account/settings') ? 'edit' : ($tab ?? 'information'),
            'companyJoining' => app(RiderCompanyRequestService::class)->riderWorkspace($user, $request->query()),
            'rider' => [
                'name' => $user->name,
                'email' => $user->email,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
                'phone' => $user->phone,
                'account_status' => $user->status,
                'kyc_status' => $user->kyc_status,
            ],
            'assignment' => [
                'company' => $profile?->company?->name,
                'hub' => $profile?->hub?->name,
                'hub_code' => $profile?->hub?->code,
                'barangay' => $profile?->assigned_barangay,
            ],
            'vehicle' => [
                'type' => $profile?->vehicle?->vehicle_type ?? $profile?->vehicle_type,
                'model' => $profile?->vehicle?->model,
                'plate_number' => $profile?->vehicle?->plate_number ?? $profile?->plate_number,
                'fleet_status' => $profile?->vehicle?->status,
                'license_number' => $profile?->license_number,
                'registration_status' => $profile?->or_cr_status,
            ],
            'scope' => $this->scopePayload($profile),
            'isOnline' => (bool) $profile?->is_available,
        ]);
    }

    public function updateProfile(Request $request): RedirectResponse
    {
        return app(IdentityCorrectionService::class)->mutateProfile($request, function () use ($request) {
            $validated = app(ProfileInputService::class)->validate($request, ['name', 'phone']);

            app(IdentityCorrectionService::class)->protectReviewedIdentity($request->user(), $validated);
            $request->user()->update([
                'name' => $validated['name'],
                'phone' => $validated['phone'] ?? null,
            ]);

            return back()->with('success', 'Account contact details updated.');
        });
    }

    public function toggleDuty(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'is_available' => ['required', 'boolean'],
        ]);

        try {
            $profile = $this->operations->setAvailability(
                $request->user()->load('courierProfile'),
                (bool) $validated['is_available']
            );
        } catch (DomainException $exception) {
            return back()->with('error', $exception->getMessage());
        }

        return back()->with(
            'success',
            $profile->is_available
                ? 'You are on duty and may receive eligible work.'
                : 'You are off duty. Existing assignments remain your responsibility.'
        );
    }

    private function scopePayload($profile): array
    {
        $hub = $profile?->hub;
        if ($hub?->logistics_company_id !== $profile?->logistics_company_id) {
            $hub = null;
        }

        return [
            'company' => $profile?->company?->name,
            'hub' => $hub?->name,
            'hubCode' => $hub?->code,
            'hubAddress' => $hub?->address,
            'hubLatitude' => $hub?->latitude !== null ? (float) $hub->latitude : null,
            'hubLongitude' => $hub?->longitude !== null ? (float) $hub->longitude : null,
            'barangay' => $profile?->assigned_barangay,
            'isAssigned' => (bool) ($profile?->logistics_company_id && $profile?->assigned_hub_id),
            'isOperational' => app(LogisticsEligibilityService::class)->isOperational($profile),
        ];
    }

    private function pickupPayload(Delivery $delivery, bool $isAvailable, User $rider): array
    {
        $held = app(HandoverHoldService::class)->held($delivery);

        return [
            'id' => $delivery->id,
            'trackingNumber' => $delivery->tracking_number,
            'orderNumber' => $delivery->order?->order_number,
            'status' => $delivery->status,
            'tracking' => $delivery->order ? app(OrderTrackingService::class)->present($delivery->order, history: false, parcel: $delivery) : null,
            'itemCount' => $delivery->order?->items?->sum('quantity') ?? 0,
            'items' => $this->parcelItems($delivery),
            'retainedByCurrentCourier' => ! $isAvailable && $this->operations->retainsParcel($delivery, $rider),
            'merchant' => [
                'name' => $delivery->pickup_store_name,
                'address' => $delivery->pickup_address,
                'latitude' => $isAvailable ? null : $delivery->pickup_latitude,
                'longitude' => $isAvailable ? null : $delivery->pickup_longitude,
                'phone' => $delivery->pickup_phone,
            ],
            'originHub' => $this->hubPayload($delivery->originBayanHub),
            'assignedAt' => $delivery->assigned_at?->toIso8601String(),
            'handoverHold' => $held,
            'nextAction' => $held ? null : ($isAvailable
                ? 'claim_pickup'
                : match ($delivery->status) {
                    'assigned', 'assigned_pickup' => 'confirm_pickup',
                    'picked_up' => 'await_origin_hub_scan',
                    default => null,
                }),
            'canMessage' => ! $isAvailable && in_array($delivery->status, ['assigned', 'assigned_pickup', 'picked_up'], true),
        ];
    }

    private function finalMilePayload(Delivery $delivery, User $rider): array
    {
        $held = app(HandoverHoldService::class)->held($delivery);

        return [
            'id' => $delivery->id,
            'trackingNumber' => $delivery->tracking_number,
            'orderNumber' => $delivery->order?->order_number,
            'status' => $delivery->status,
            'itemCount' => $delivery->order?->items?->sum('quantity') ?? 0,
            'items' => $this->parcelItems($delivery),
            'retainedByCurrentCourier' => $this->operations->retainsParcel($delivery, $rider),
            'tracking' => $delivery->order ? app(OrderTrackingService::class)->present($delivery->order, history: false, parcel: $delivery) : null,
            'recipient' => [
                'name' => $delivery->delivery_recipient_name,
                'address' => $delivery->delivery_address,
                'phone' => $delivery->delivery_phone,
                'latitude' => $delivery->order?->destination_latitude,
                'longitude' => $delivery->order?->destination_longitude,
            ],
            'payment' => [
                'method' => strtoupper((string) $delivery->order?->payment_method),
                'codAmount' => $delivery->order?->payment_method === 'cod'
                    ? (float) $delivery->order->total_amount
                    : null,
                'codAmountCents' => $delivery->order?->payment_method === 'cod'
                    ? CodMoney::cents($delivery->order->total_amount)
                    : null,
            ],
            'destinationHub' => $this->hubPayload($delivery->destinationBayanHub),
            'assignedAt' => $delivery->assigned_at?->toIso8601String(),
            'handoverHold' => $held,
            'nextAction' => $held ? null : ($delivery->status === OrderStateMachineService::STATUS_ASSIGNED_TO_RIDER
                ? 'start_delivery'
                : ($delivery->status === 'delivery_failed' ? 'return_to_hub' : 'complete_delivery')),
            'failureAttempts' => $delivery->failure_attempts,
            'failureReason' => DeliveryRecoveryService::REASONS[$delivery->failure_reason] ?? $delivery->failure_reason,
            'canMessage' => true,
        ];
    }

    private function parcelItems(Delivery $delivery): array
    {
        return $delivery->order?->items?->map(fn ($item) => [
            'name' => $item->product?->name ?? 'Product unavailable',
            'quantity' => (int) $item->quantity,
        ])->values()->all() ?? [];
    }

    private function activityPayload(Delivery $delivery): array
    {
        return [
            'id' => $delivery->id,
            'trackingNumber' => $delivery->tracking_number,
            'orderNumber' => $delivery->order?->order_number,
            'recipientName' => $delivery->delivery_recipient_name,
            'deliveryAddress' => $delivery->delivery_address,
            'paymentMethod' => strtoupper((string) $delivery->order?->payment_method),
            'destinationHub' => $delivery->destinationBayanHub?->name,
            'deliveredAt' => $delivery->delivered_at?->toIso8601String(),
        ];
    }

    private function hubPayload(?LogisticsHub $hub): array
    {
        return [
            'name' => $hub?->name,
            'code' => $hub?->code,
            'address' => $hub?->address,
            'latitude' => $hub?->latitude,
            'longitude' => $hub?->longitude,
        ];
    }
}
