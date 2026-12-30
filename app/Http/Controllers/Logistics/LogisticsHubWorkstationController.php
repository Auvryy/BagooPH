<?php

namespace App\Http\Controllers\Logistics;

use App\Http\Controllers\Controller;
use App\Models\BuyerReturnParcel;
use App\Models\Delivery;
use App\Models\DeliveryCheckpoint;
use App\Models\HubHandler;
use App\Models\LogisticsFleet;
use App\Models\LogisticsHub;
use App\Models\LogisticsManifestEvent;
use App\Models\LogisticsManifestParcel;
use App\Models\MissingParcelInvestigation;
use App\Models\MotherBag;
use App\Models\MotherBagParcel;
use App\Models\Order;
use App\Models\SlaPause;
use App\Models\User;
use App\Rules\ApplicationText;
use App\Rules\AsciiPositiveInteger;
use App\Services\Finance\ShipmentLossCustody;
use App\Services\Logistics\DeliveryRecoveryService;
use App\Services\Logistics\DeliveryReturnService;
use App\Services\Logistics\DispatchRecoveryService;
use App\Services\Logistics\FleetDispatchEngine;
use App\Services\Logistics\HandoverHoldService;
use App\Services\Logistics\HubBatchScanService;
use App\Services\Logistics\HubFleetService;
use App\Services\Logistics\HubParcelWorkstationService;
use App\Services\Logistics\HubScanTransferService;
use App\Services\Logistics\LogisticsEligibilityService;
use App\Services\Logistics\LogisticsManifestService;
use App\Services\Logistics\LogisticsPlacementService;
use App\Services\Logistics\LogisticsRoutingEngine;
use App\Services\Logistics\LogisticsSortingInputService;
use App\Services\Logistics\MisrouteTrapService;
use App\Services\Logistics\OrderStateMachineService;
use App\Services\Logistics\ParcelRecoveryService;
use App\Services\Logistics\ParcelScanEvidenceService;
use App\Services\Logistics\PickupClaimService;
use App\Services\Logistics\RiderCompanyRequestService;
use App\Services\Logistics\WaybillScanInputService;
use App\Services\Monitoring\EtaCalculationService;
use App\Services\Returns\BuyerReturnRecoveryService;
use Carbon\CarbonImmutable;
use DomainException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;

class LogisticsHubWorkstationController extends Controller
{
    public function __construct(private readonly LogisticsEligibilityService $eligibility) {}

    /**
     * A picked-up parcel is physically on its way to the origin Bayan Hub,
     * but it is not in hub custody until the hub operator records the intake
     * scan. Keep it visible to that origin facility so the handoff cannot
     * disappear between the pickup rider and the workstation.
     */
    protected function scopeDeliveriesAtHubs($query, $hubIds, ?int $companyId = null)
    {
        $hubIds = collect($hubIds)->filter()->values();

        if ($companyId) {
            $query->where('logistics_company_id', $companyId);
        }

        return $query->where(function ($scope) use ($hubIds) {
            $scope->whereIn('current_hub_id', $hubIds)
                ->orWhere(function ($pendingIntake) use ($hubIds) {
                    $pendingIntake
                        ->whereIn('origin_bayan_hub_id', $hubIds)
                        ->whereNull('current_hub_id')
                        ->where('status', OrderStateMachineService::STATUS_PICKED_UP);
                })->orWhere(function ($returning) use ($hubIds) {
                    $returning->whereIn('destination_bayan_hub_id', $hubIds)->whereNull('current_hub_id')->whereRaw("deliveries.status = 'delivery_failed'");
                });
        });
    }

    /**
     * Primary workstation index for hub operators and warehouse handlers.
     */
    public function index(Request $request): Response
    {
        return $this->dashboard($request);
    }

    /**
     * Active facility resolver helper.
     */
    protected function getActiveHub(Request $request, ?User $user): array
    {
        [$hub, $hubs] = $this->eligibility->hubContext($request, strict: true);
        if ($hub && $request->hasSession()) {
            $request->session()->put('active_hub_id', $hub->id);
        }

        return [$hub, $hubs];
    }

    /**
     * Company command center with an optional owned-facility filter.
     */
    public function dashboard(Request $request): Response
    {
        $user = $request->user();
        [$activeHub, $accessibleHubs] = $this->getActiveHub($request, $user);
        $company = $accessibleHubs->first()?->company;
        $isCompanyAdministrator = $user && $this->eligibility->isCompanyManager($user);
        $canScan = $activeHub && $user?->isLogistics() && $this->eligibility->canScan($user, $activeHub);

        $requestedHubId = $request->integer('hub_id');
        $scopeHub = $requestedHubId > 0
            ? $accessibleHubs->firstWhere('id', $requestedHubId)
            : null;

        if (! $isCompanyAdministrator) {
            $scopeHub = $activeHub;
        }

        $scopeHubIds = $scopeHub
            ? collect([$scopeHub->id])
            : $accessibleHubs->pluck('id');

        $terminalStatuses = ['delivered', 'customer_collected', 'completed', 'cancelled', 'returned'];
        $exceptionStatuses = ['failed', OrderStateMachineService::STATUS_DELIVERY_FAILED, OrderStateMachineService::STATUS_RETURN_TO_SENDER];
        $outboundCheckpointTypes = [
            OrderStateMachineService::STATUS_IN_TRANSIT_TO_MOTHER_HUB,
            OrderStateMachineService::STATUS_IN_TRANSIT_TO_DEST_HUB,
            OrderStateMachineService::STATUS_OUT_FOR_DELIVERY,
        ];

        $deliveryQuery = fn () => $this->scopeDeliveriesAtHubs(Delivery::query(), $scopeHubIds, $company?->id);
        $custodyQuery = fn () => Delivery::query()
            ->when($company?->id, fn ($query, $companyId) => $query->where('logistics_company_id', $companyId))
            ->whereIn('current_hub_id', $scopeHubIds);

        $parcelsInCustody = $custodyQuery()->whereNotIn('status', $terminalStatuses)->count();
        $readyForDispatch = $custodyQuery()->whereIn('status', [
            OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN,
            OrderStateMachineService::STATUS_ASSIGNED_TO_RIDER,
        ])->count();
        $exceptions = $custodyQuery()->whereIn('status', $exceptionStatuses)->count();
        $manilaToday = CarbonImmutable::now('Asia/Manila')->startOfDay();
        $manilaWindowStart = $manilaToday->subDays(6);

        $dispatchedToday = DeliveryCheckpoint::query()
            ->whereIn('hub_id', $scopeHubIds)
            ->whereHas('delivery', fn ($query) => $query->where('logistics_company_id', $company?->id ?? 0))
            ->whereIn('checkpoint_type', $outboundCheckpointTypes)
            ->whereBetween('created_at', [$manilaToday->utc(), $manilaToday->addDay()->utc()])
            ->count();

        $inboundCheckpointTypes = [
            OrderStateMachineService::STATUS_ARRIVED_AT_ORIGIN_HUB,
            OrderStateMachineService::STATUS_ARRIVED_AT_MOTHER_HUB,
            OrderStateMachineService::STATUS_ARRIVED_AT_DEST_HUB,
        ];
        $movementCheckpoints = DeliveryCheckpoint::query()
            ->whereIn('hub_id', $scopeHubIds)
            ->whereHas('delivery', fn ($query) => $query->where('logistics_company_id', $company?->id ?? 0))
            ->whereIn('checkpoint_type', [...$inboundCheckpointTypes, ...$outboundCheckpointTypes])
            ->where('created_at', '>=', $manilaWindowStart->utc())
            ->get(['checkpoint_type', 'created_at'])
            ->groupBy(fn (DeliveryCheckpoint $checkpoint) => $checkpoint->created_at->timezone('Asia/Manila')->toDateString());

        $movement = collect(range(6, 0))->map(function (int $daysAgo) use (
            $movementCheckpoints,
            $manilaToday,
            $inboundCheckpointTypes,
            $outboundCheckpointTypes
        ) {
            $date = $manilaToday->subDays($daysAgo);
            $dayCheckpoints = $movementCheckpoints->get($date->toDateString(), collect());

            return [
                'date' => $date->toDateString(),
                'label' => $date->format('D'),
                'inbound' => $dayCheckpoints->whereIn('checkpoint_type', $inboundCheckpointTypes)->count(),
                'outbound' => $dayCheckpoints->whereIn('checkpoint_type', $outboundCheckpointTypes)->count(),
            ];
        });

        $counterPickupCount = $custodyQuery()
            ->where('delivery_type', 'hub_self_pickup')
            ->whereIn('status', [
                OrderStateMachineService::STATUS_ARRIVED_AT_DEST_HUB,
                OrderStateMachineService::STATUS_READY_FOR_HUB_PICKUP,
            ])
            ->count();

        $unexpected = app(ParcelRecoveryService::class)->observations($user)
            ->where(function ($query) use ($scopeHubIds) {
                $query->whereIn('hub_id', $scopeHubIds)
                    ->orWhereHas('recoveryCase', fn ($case) => $case
                        ->where(function ($work) use ($scopeHubIds) {
                            $work->where('state', 'held')->whereHas('delivery', fn ($parcel) => $parcel
                                ->where('status', ParcelRecoveryService::HELD)->whereIn('current_hub_id', $scopeHubIds));
                            $work->orWhere(function ($arriving) use ($scopeHubIds) {
                                $arriving->where('state', 'in_transit')->whereHas('manifests', fn ($manifest) => $manifest
                                    ->where('status', 'dispatched')->whereIn('destination_hub_id', $scopeHubIds));
                            });
                        }));
            })
            ->whereHas('manifest', fn ($query) => $query->where('logistics_company_id', $company?->id ?? 0));
        $resolvedUnexpected = LogisticsManifestEvent::where('event_type', 'resolve-discrepancy')
            ->whereIn('manifest_id', $unexpected->clone()->select('manifest_id'))->get(['payload'])->pluck('payload.source_event_id');
        $unexpectedCount = $unexpected->whereNotIn('id', $resolvedUnexpected)->count();

        $attentionQueue = [
            [
                'key' => 'failed_delivery',
                'label' => 'Failed deliveries',
                'count' => $exceptions,
                'href' => route('hub.deliveries', ['status' => 'delivery_failed']),
                'tone' => 'danger',
            ],
            [
                'key' => 'awaiting_rider',
                'label' => 'Waiting for rider assignment',
                'count' => $deliveryQuery()->where('status', OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN)->count(),
                'href' => route('hub.deliveries', ['status' => 'sorted_to_barangay_bin']),
                'tone' => 'warning',
            ],
            [
                'key' => 'counter_pickup',
                'label' => 'Awaiting counter collection',
                'count' => $counterPickupCount,
                'href' => route('hub.counter'),
                'tone' => 'info',
            ],
            [
                'key' => 'next_scan',
                'label' => 'Awaiting next hub scan',
                'count' => $deliveryQuery()->whereIn('status', [
                    OrderStateMachineService::STATUS_PICKED_UP,
                    OrderStateMachineService::STATUS_ARRIVED_AT_ORIGIN_HUB,
                    OrderStateMachineService::STATUS_IN_TRANSIT_TO_MOTHER_HUB,
                    OrderStateMachineService::STATUS_ARRIVED_AT_MOTHER_HUB,
                    OrderStateMachineService::STATUS_SORTED_TO_LINE_HAUL,
                    OrderStateMachineService::STATUS_IN_TRANSIT_TO_DEST_HUB,
                ])->count(),
                'href' => route($canScan ? 'hub.scan.station' : 'hub.deliveries'),
                'tone' => 'neutral',
            ],
            [
                'key' => 'parcel_recovery', 'label' => 'Unexpected parcels needing recovery', 'count' => $unexpectedCount,
                'href' => route('hub.parcel-recovery.index'), 'tone' => 'warning',
            ],
        ];

        $parcelFlow = [
            'origin_hub' => $custodyQuery()->where('status', OrderStateMachineService::STATUS_ARRIVED_AT_ORIGIN_HUB)->count(),
            'mother_hub_transit' => $custodyQuery()->whereIn('status', [
                OrderStateMachineService::STATUS_IN_TRANSIT_TO_MOTHER_HUB,
                OrderStateMachineService::STATUS_ARRIVED_AT_MOTHER_HUB,
                OrderStateMachineService::STATUS_SORTED_TO_LINE_HAUL,
                OrderStateMachineService::STATUS_IN_TRANSIT_TO_DEST_HUB,
            ])->count(),
            'destination_hub' => $custodyQuery()
                ->where('delivery_type', '!=', 'hub_self_pickup')
                ->whereIn('status', [
                    OrderStateMachineService::STATUS_ARRIVED_AT_DEST_HUB,
                    OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN,
                    OrderStateMachineService::STATUS_ASSIGNED_TO_RIDER,
                ])->count(),
            'final_mile' => $custodyQuery()->where('status', OrderStateMachineService::STATUS_OUT_FOR_DELIVERY)->count(),
            'counter_pickup' => $counterPickupCount,
        ];

        $facilities = LogisticsHub::query()
            ->whereIn('id', $scopeHubIds)
            ->withCount([
                'currentDeliveries as parcels_count' => fn ($query) => $query->whereColumn('deliveries.logistics_company_id', 'logistics_hubs.logistics_company_id')->whereNotIn('status', $terminalStatuses),
                'outboundDeliveries as awaiting_origin_intake_count' => fn ($query) => $query
                    ->whereColumn('deliveries.logistics_company_id', 'logistics_hubs.logistics_company_id')
                    ->whereNull('current_hub_id')
                    ->where('status', OrderStateMachineService::STATUS_PICKED_UP),
                'currentDeliveries as exceptions_count' => fn ($query) => $query->whereColumn('deliveries.logistics_company_id', 'logistics_hubs.logistics_company_id')->whereIn('status', $exceptionStatuses),
                'fleet as active_fleet_count' => fn ($query) => $query->ready(),
            ])
            ->orderBy('tier')
            ->orderBy('name')
            ->get()
            ->map(fn (LogisticsHub $hub) => [
                'id' => $hub->id,
                'name' => $hub->name,
                'code' => $hub->code,
                'tier' => $hub->tier,
                'city_municipality' => $hub->city_municipality,
                'parcels' => $hub->parcels_count,
                'awaiting_origin_intake' => $hub->awaiting_origin_intake_count,
                'exceptions' => $hub->exceptions_count,
                'active_fleet' => $hub->active_fleet_count,
                'capacity' => $hub->capacity,
                'utilization_rate' => $hub->capacity > 0
                    ? round(($hub->parcels_count / $hub->capacity) * 100, 1)
                    : 0,
            ]);

        $recentActivity = DeliveryCheckpoint::query()
            ->with(['delivery', 'hub', 'scannedBy'])
            ->whereIn('hub_id', $scopeHubIds)
            ->whereHas('delivery', fn ($query) => $query->where('logistics_company_id', $company?->id ?? 0))
            ->latest()
            ->limit(8)
            ->get()
            ->map(fn (DeliveryCheckpoint $checkpoint) => [
                'id' => $checkpoint->id,
                'tracking_number' => $checkpoint->delivery?->tracking_number ?? $checkpoint->barcode_scanned,
                'event' => $checkpoint->checkpoint_type,
                'facility' => $checkpoint->hub?->name ?? $checkpoint->location_name,
                'operator' => $checkpoint->scannedBy?->name ?? 'System',
                'timestamp' => $checkpoint->created_at->format('M d, Y · H:i'),
                'relative_time' => $checkpoint->created_at->diffForHumans(),
            ]);

        $monitoring = Schema::hasTable('sla_clocks')
            ? app(DispatchRecoveryService::class)->telemetry($company?->id, $scopeHub?->id)
            : null;
        $activeSlaPauses = Schema::hasTable('sla_pauses')
            ? SlaPause::active()->get()->filter(
                fn (SlaPause $pause) => $pause->matchesContext(
                    $company?->id,
                    $scopeHubIds->all(),
                    $accessibleHubs->pluck('province')->filter()->unique()->all()
                )
            )->map(fn (SlaPause $pause) => [
                'id' => $pause->id,
                'reference' => $pause->reference,
                'title' => $pause->title,
                'reason_code' => $pause->reason_code,
                'scope_type' => $pause->scope_type,
                'scope_value' => $pause->scope_value,
            ])->values()
            : [];
        $openInvestigationsCount = Schema::hasTable('missing_parcel_investigations')
            ? MissingParcelInvestigation::query()
                ->where('status', 'investigating')
                ->when($company?->id, fn ($q, $cid) => $q->where('logistics_company_id', $cid))
                ->when($scopeHub?->id, fn ($q, $hid) => $q->where('hub_id', $hid))
                ->count()
            : 0;

        return Inertia::render('Hub/Dashboard', [
            'scope' => [
                'mode' => $scopeHub ? 'hub' : 'company',
                'company_name' => $company?->name ?? 'Logistics Company',
                'company_code' => $company?->code,
                'selected_hub_id' => $scopeHub?->id,
                'hubs' => $accessibleHubs->map(fn (LogisticsHub $hub) => [
                    'id' => $hub->id,
                    'name' => $hub->name,
                    'code' => $hub->code,
                    'tier' => $hub->tier,
                ])->values(),
                'can_view_company' => $isCompanyAdministrator,
                'can_scan' => $canScan,
            ],
            'stats' => [
                'parcels_in_custody' => $parcelsInCustody,
                'ready_for_dispatch' => $readyForDispatch,
                'exceptions' => $exceptions,
                'dispatched_today' => $dispatchedToday,
            ],
            'attentionQueue' => $attentionQueue,
            'movement' => $movement,
            'parcelFlow' => $parcelFlow,
            'facilities' => $facilities,
            'recentActivity' => $recentActivity,
            'monitoring' => $monitoring,
            'activeSlaPauses' => $activeSlaPauses,
            'openInvestigationsCount' => $openInvestigationsCount,
        ]);
    }

    /**
     * Hub & sortation network topology overview.
     */
    public function network(Request $request): Response
    {
        $user = $request->user();
        [$activeHub, $accessibleHubs] = $this->getActiveHub($request, $user);
        $company = $accessibleHubs->first()?->company;
        $isCompanyAdministrator = $user && $this->eligibility->isCompanyManager($user);
        $terminalStatuses = ['delivered', 'customer_collected', 'completed', 'cancelled', 'returned'];

        $networkHubs = LogisticsHub::query()
            ->with('company')
            ->withCount([
                'handlers as handlers_count' => fn ($query) => $query->eligible(),
                'fleet as fleet_count' => fn ($query) => $query->ready(),
                'currentDeliveries as parcel_count' => fn ($query) => $query->whereColumn('deliveries.logistics_company_id', 'logistics_hubs.logistics_company_id')->whereNotIn('status', $terminalStatuses),
                'outboundDeliveries as awaiting_origin_intake_count' => fn ($query) => $query
                    ->whereColumn('deliveries.logistics_company_id', 'logistics_hubs.logistics_company_id')
                    ->whereNull('current_hub_id')
                    ->where('status', OrderStateMachineService::STATUS_PICKED_UP),
                'currentDeliveries as ready_pickup_count' => fn ($query) => $query
                    ->whereColumn('deliveries.logistics_company_id', 'logistics_hubs.logistics_company_id')
                    ->where('delivery_type', 'hub_self_pickup')
                    ->whereIn('status', [
                        OrderStateMachineService::STATUS_ARRIVED_AT_DEST_HUB,
                        OrderStateMachineService::STATUS_READY_FOR_HUB_PICKUP,
                    ]),
            ])
            ->whereIn('id', $accessibleHubs->pluck('id'))
            ->orderBy('tier')
            ->orderBy('name')
            ->get()
            ->map(function ($h) {
                $parcelCount = $h->parcel_count;
                $utilization = $h->capacity > 0 ? round(($parcelCount / $h->capacity) * 100, 1) : 0;

                return [
                    'id' => $h->id,
                    'name' => $h->name,
                    'code' => $h->code,
                    'tier' => $h->tier,
                    'parent_hub_id' => $h->parent_hub_id,
                    'company_name' => $h->company?->name ?? 'Bagoo Express Dispatch Fleet',
                    'company_code' => $h->company?->code ?? 'BGX',
                    'province' => $h->province,
                    'city_municipality' => $h->city_municipality,
                    'barangay' => $h->barangay,
                    'address' => $h->address,
                    'latitude' => $h->latitude,
                    'longitude' => $h->longitude,
                    'capacity' => $h->capacity,
                    'coverage_barangays' => $h->coverage_barangays ?? [],
                    'allows_self_pickup' => (bool) $h->allows_self_pickup,
                    'is_active' => (bool) $h->is_active,
                    'handlers_count' => $h->handlers_count,
                    'fleet_count' => $h->fleet_count,
                    'parcel_count' => $parcelCount,
                    'awaiting_origin_intake_count' => $h->awaiting_origin_intake_count,
                    'ready_pickup_count' => $h->ready_pickup_count,
                    'utilization' => $utilization,
                ];
            });

        $accessibleIds = $accessibleHubs->pluck('id')->all();
        $directoryHubs = $company && $accessibleIds !== []
            ? LogisticsHub::eligible()
                ->with('company')
                ->where('logistics_company_id', $company->id)
                ->orderBy('tier')
                ->orderBy('name')
                ->get()
                ->map(fn (LogisticsHub $h) => [
                    'id' => $h->id,
                    'name' => $h->name,
                    'code' => $h->code,
                    'tier' => $h->tier,
                    'parent_hub_id' => $h->parent_hub_id,
                    'company_name' => $h->company?->name ?? $company->name,
                    'company_code' => $h->company?->code ?? $company->code,
                    'province' => $h->province,
                    'city_municipality' => $h->city_municipality,
                    'barangay' => $h->barangay,
                    'address' => $h->address,
                    'latitude' => $h->latitude,
                    'longitude' => $h->longitude,
                    'allows_self_pickup' => (bool) $h->allows_self_pickup,
                    'is_active' => (bool) $h->is_active,
                ])
                ->values()
            : collect();

        $canManageNetwork = $this->eligibility->isCompanyManager($user, $company?->id);
        $handlers = $canManageNetwork && $company
            ? HubHandler::query()
                ->where('logistics_company_id', $company->id)
                ->where('is_active', true)
                ->with(['user:id,name,email', 'hub:id,name,code,tier'])
                ->orderBy('hub_id')
                ->orderBy('id')
                ->get()
                ->filter(fn (HubHandler $assignment) => $assignment->user && $assignment->hub)
                ->values()
                ->map(fn (HubHandler $assignment) => [
                    'id' => $assignment->id,
                    'user_id' => $assignment->user_id,
                    'name' => $assignment->user->name,
                    'email' => $assignment->user->email,
                    'hub_id' => $assignment->hub_id,
                    'hub_name' => $assignment->hub->name,
                    'hub_code' => $assignment->hub->code,
                    'job_role' => in_array($assignment->job_role, HubHandler::JOB_ROLES, true) ? $assignment->job_role : HubHandler::JOB_ROLE_ALL,
                    'role_title' => $assignment->role_title,
                ])
            : collect();

        return Inertia::render('Hub/Network', [
            'riderIntake' => app(RiderCompanyRequestService::class)->companyWorkspace($user, $request->query()),
            'scope' => [
                'company_name' => $company?->name ?? 'Logistics Company',
                'company_code' => $company?->code,
                'active_hub_id' => $activeHub?->id,
                'can_switch_facility' => $isCompanyAdministrator,
                'can_manage_workers' => $canManageNetwork,
                'can_scan' => $activeHub && $this->eligibility->canScan($user, $activeHub),
            ],
            'hubs' => $networkHubs,
            'companyDirectoryHubs' => $directoryHubs,
            'handlers' => $handlers,
            'placementVehicles' => $isCompanyAdministrator
                ? LogisticsFleet::ready()->where('logistics_company_id', $company?->id ?? 0)
                    ->orderBy('plate_number')->get(['id', 'hub_id', 'plate_number', 'assigned_driver_id'])
                    ->map(fn ($vehicle) => [...$vehicle->only(['id', 'hub_id', 'plate_number']), 'assigned' => $vehicle->assigned_driver_id !== null])
                : [],
        ]);
    }

    public function placeResource(Request $request, LogisticsPlacementService $placements): JsonResponse|RedirectResponse
    {
        $user = $request->user();
        abort_unless($this->eligibility->isCompanyManager($user) || $this->eligibility->teamHub($user), 403, 'Only a hub’s full-access account or the company owner can manage personnel.');
        if (is_string($request->input('email'))) {
            $request->merge(['email' => strtolower(trim($request->input('email')))]);
        }
        $validated = $request->validate([
            'kind' => 'required|in:handler,courier',
            'email' => 'required|string|email|max:254',
            'hub_id' => 'required|integer|exists:logistics_hubs,id',
            'job_role' => 'exclude_unless:kind,handler|nullable|in:all,intake,pack_dispatch',
            'vehicle_id' => 'exclude_unless:kind,courier|nullable|integer|exists:logistics_fleet,id',
            'barangay' => ['exclude_unless:kind,courier', 'nullable', 'string', new ApplicationText('notes', 1, 255)],
            'current_hub_id' => 'exclude_unless:kind,courier|nullable|integer|exists:logistics_hubs,id',
        ]);
        [$hub] = $this->eligibility->hubContext($request, strict: true);
        $account = User::where('role', $validated['kind'] === 'courier' ? 'courier' : 'logistics')
            ->whereRaw('LOWER(TRIM(email)) = ?', [strtolower(trim($validated['email']))])->first();
        if (! $account) {
            if (! $request->wantsJson()) {
                throw ValidationException::withMessages(['email' => 'Choose an approved account eligible for this network.']);
            }

            return $this->operationError($request, 'Choose an approved account eligible for this network.');
        }
        try {
            if ($validated['kind'] === 'handler') {
                $placements->assignHandler(
                    $request->user(),
                    $hub,
                    $account,
                    $validated['job_role'] ?? HubHandler::JOB_ROLE_ALL,
                );
            } else {
                $placements->placeCourier($request->user(), $hub, $account,
                    isset($validated['vehicle_id']) ? (int) $validated['vehicle_id'] : null,
                    $validated['barangay'] ?? null,
                    isset($validated['current_hub_id']) ? (int) $validated['current_hub_id'] : null);
            }
        } catch (HttpException $exception) {
            if ($exception->getStatusCode() !== 409 || $request->wantsJson()) {
                throw $exception;
            }

            throw ValidationException::withMessages(['email' => $exception->getMessage()]);
        } catch (DomainException $exception) {
            if (! $request->wantsJson()) {
                throw ValidationException::withMessages(['email' => $exception->getMessage()]);
            }

            return $this->operationError($request, $exception->getMessage());
        }
        if ($request->wantsJson()) {
            return response()->json(['success' => true, 'message' => 'Personnel placement saved.']);
        }

        return back()->with('success', 'Personnel placement saved.');
    }

    public function updateHandlerJobRole(Request $request, HubHandler $handler, LogisticsPlacementService $placements): JsonResponse|RedirectResponse
    {
        $hub = LogisticsHub::find($handler->hub_id);
        abort_unless($this->eligibility->isCompanyManager($request->user(), $handler->logistics_company_id)
            || ($hub && $handler->user_id !== $request->user()->id && $this->eligibility->canManageHubTeam($request->user(), $hub)), 403, 'Only this hub’s full-access account or the company owner can change worker jobs.');
        $validated = $request->validate([
            'job_role' => 'required|in:all,intake,pack_dispatch',
        ]);

        try {
            $updated = $placements->updateHandlerJobRole($request->user(), $handler, $validated['job_role']);
        } catch (DomainException $exception) {
            if (! $request->wantsJson()) {
                throw ValidationException::withMessages(['job_role' => $exception->getMessage()]);
            }

            return $this->operationError($request, $exception->getMessage());
        }

        $label = HubHandler::jobRoleLabel($updated->job_role);
        if ($request->wantsJson()) {
            return response()->json(['success' => true, 'job_role' => $updated->job_role, 'message' => "Worker locked to {$label}."]);
        }

        return back()->with('success', "Worker job lock updated to {$label}.");
    }

    /**
     * Multi-tier vehicle fleet management.
     */
    public function storeFleet(Request $request, HubFleetService $fleet): RedirectResponse
    {
        $request->validate(['hub_id' => ['required', 'integer', 'min:1']]);
        [$hub] = $this->getActiveHub($request, $request->user());
        abort_unless($hub, 403);
        $fleet->register($request->user(), $hub, $request->all());

        return redirect()->route('hub.fleet', ['hub_id' => $hub->id])
            ->with('success', 'Vehicle added. A named transport driver makes an active truck or van available for dispatch.');
    }

    public function updateFleet(Request $request, LogisticsFleet $vehicle, HubFleetService $fleet): RedirectResponse
    {
        $request->validate(['hub_id' => ['required', 'integer', 'min:1']]);
        [$hub] = $this->getActiveHub($request, $request->user());
        abort_unless($hub, 403);
        $fleet->update($request->user(), $hub, $vehicle, $request->all());

        return redirect()->route('hub.fleet', ['hub_id' => $hub->id])->with('success', 'Vehicle updated. A moved driver is off duty at the new hub.');
    }

    public function fleet(Request $request): Response
    {
        $user = $request->user();
        [$activeHub, $hubs] = $this->getActiveHub($request, $user);

        $selectedTier = $request->query('tier', 'all');
        $selectedStatus = $request->query('status', 'all');

        $fleetBase = LogisticsFleet::query()
            ->whereIn('hub_id', $activeHub ? app(HubFleetService::class)->destinations($user, $activeHub)->pluck('id')->push($activeHub->id)->unique() : [])
            ->where('logistics_company_id', $activeHub?->logistics_company_id ?? 0);
        $fleetQuery = (clone $fleetBase)->with(['hub', 'driver.courierProfile', 'company']);

        if ($selectedTier !== 'all') {
            $fleetQuery->where('vehicle_type', $selectedTier);
        }

        if ($selectedStatus !== 'all') {
            $fleetQuery->where('status', $selectedStatus);
        }

        $fleet = $fleetQuery->latest()->get()->map(function ($f) {
            $driver = $f->driver;
            if ($driver?->courierProfile?->logistics_company_id !== $f->logistics_company_id
                || $driver?->courierProfile?->assigned_hub_id !== $f->hub_id
                || $driver?->courierProfile?->vehicle_id !== $f->id) {
                $driver = null;
            }

            return [
                'id' => $f->id,
                'hub_id' => $f->hub_id,
                'assigned_driver_id' => $f->assigned_driver_id,
                'transport_driver_id' => $f->transport_driver_id,
                'driver_on_duty' => $f->transport_driver_id ? $f->transportDriver?->status === 'active' : (bool) $driver?->courierProfile?->is_available,
                'edit_token' => HubFleetService::stateToken($f),
                'plate_number' => $f->plate_number,
                'vehicle_type' => $f->vehicle_type,
                'model' => $f->model,
                'capacity_kg' => (float) $f->capacity_kg,
                'status' => $f->status,
                'hub_name' => $f->hub?->name ?? 'Unassigned Hub',
                'hub_code' => $f->hub?->code ?? 'N/A',
                'driver_name' => $f->transportDriver?->name ?? $driver?->name ?? 'Unassigned Driver',
                'driver_phone' => $f->transportDriver?->phone ?? $driver?->phone ?? 'N/A',
                'driver_email' => $driver?->email ?? 'N/A',
            ];
        });

        $fleetStats = [
            'total' => (clone $fleetBase)->count(),
            'active' => (clone $fleetBase)->ready()->count(),
            'motorcycles' => (clone $fleetBase)->where('vehicle_type', 'motorcycle')->count(),
            'vans' => (clone $fleetBase)->where('vehicle_type', 'l300_van')->count(),
            'trucks' => (clone $fleetBase)->where('vehicle_type', 'wing_truck')->count(),
        ];

        return Inertia::render('Hub/Fleet', [
            'canRegisterVehicle' => $activeHub && app(HubFleetService::class)->canRegister($user, $activeHub),
            'vehicleDefaults' => HubFleetService::DEFAULT_CAPACITIES,
            'transportDrivers' => $activeHub ? app(HubFleetService::class)->transportDrivers($user, $activeHub) : [],
            'drivers' => $activeHub ? app(HubFleetService::class)->drivers($user, $activeHub) : [],
            'assignmentHubs' => $activeHub ? app(HubFleetService::class)->destinations($user, $activeHub)->map(fn ($hub) => ['id' => $hub->id, 'name' => $hub->name, 'code' => $hub->code, 'tier' => $hub->tier]) : [],
            'activeHub' => $activeHub,
            'hubs' => $hubs,
            'fleet' => $fleet,
            'stats' => $fleetStats,
            'filters' => [
                'tier' => $selectedTier,
                'status' => $selectedStatus,
            ],
        ]);
    }

    /**
     * Filterable parcels and waybill registry.
     */
    public function deliveries(Request $request, HubParcelWorkstationService $workstation): Response
    {
        $filters = $request->validate(['search' => 'nullable|string|max:120', 'status' => 'nullable|string|max:80', 'delivery_type' => 'nullable|string|in:all,doorstep,hub_self_pickup', 'page' => ['nullable', new AsciiPositiveInteger, 'integer', 'min:1', 'max:1000000']]);
        $user = $request->user();
        [$activeHub, $hubs] = $this->getActiveHub($request, $user);

        $search = trim($filters['search'] ?? '');
        $statusFilter = $filters['status'] ?? 'all';
        $deliveryType = $filters['delivery_type'] ?? 'all';

        $basePath = $request->is('hub/*') ? '/hub' : '';
        $riders = null;
        $isTransportVehicle = fn ($profile) => in_array(strtolower(trim((string) $profile->vehicle_type)), ['closed_van', 'closed van', 'van', 'truck', 'box_truck', 'line_haul', 'cargo_van'], true);
        $eligibleRiders = function () use ($activeHub, &$riders, $isTransportVehicle) {
            return $riders ??= $this->eligibility->riderCandidates($activeHub)->get()
                ->reject($isTransportVehicle)
                ->map(fn ($profile) => [
                    'id' => $profile->user_id,
                    'name' => $profile->user?->name ?? 'Rider',
                    'assigned_barangay' => $profile->assigned_barangay,
                    'vehicle_type' => $profile->vehicle_type,
                ])->values();
        };

        $deliveries = function () use ($activeHub, $workstation, $user, $eligibleRiders, $basePath, $search, $statusFilter, $deliveryType) {
            $withRelations = [
                'order.buyer',
                'order.items.product',
                'originBayanHub',
                'originMotherHub',
                'destinationBayanHub',
                'destinationMotherHub',
                'assignedRider.courierProfile',
                'courier',
                'currentHub',
                'latestCustodyCheckpoint',
                'latestOriginalCheckpoint',
                'pickupClaim',
            ];
            $hasDispatchEscalations = Schema::hasTable('dispatch_escalations');
            if ($hasDispatchEscalations) {
                $withRelations[] = 'dispatchEscalation';
            }

            $query = $workstation->registry($activeHub)->with($withRelations);

            if ($search !== '') {
                $query->where(function ($q) use ($search) {
                    $q->where('tracking_number', 'like', "%{$search}%")
                        ->orWhereHas('order', fn ($oq) => $oq->where('order_number', 'like', "%{$search}%"))
                        ->orWhereHas('order.buyer', fn ($bq) => $bq->where('name', 'like', "%{$search}%"));
                });
            }

            $workstation->filter($query, $statusFilter, $activeHub);

            if ($deliveryType !== 'all') {
                $query->where('delivery_type', $deliveryType);
            }

            $etaService = app(EtaCalculationService::class);
            $ridersByHub = [];
            $canScanByHub = [];
            $isCompanyManager = $user && ($user->isAdmin() || $this->eligibility->isCompanyManager($user));
            $paginated = $query->latest()->paginate(15)->withPath($basePath.'/deliveries')->withQueryString();
            $preloadedGuidance = $workstation->preloadGuidanceContext($paginated->getCollection(), $activeHub, $user);
            if ($activeHub && array_key_exists('can_scan', $preloadedGuidance)) {
                $canScanByHub[$activeHub->id] = (bool) $preloadedGuidance['can_scan'];
            }

            return $paginated->through(function ($d) use ($activeHub, $workstation, $user, $eligibleRiders, $basePath, $etaService, &$ridersByHub, &$canScanByHub, $hasDispatchEscalations, $preloadedGuidance) {
                $isAwaitingOriginIntake = $activeHub
                    && $d->status === OrderStateMachineService::STATUS_PICKED_UP
                    && $d->origin_bayan_hub_id === $activeHub->id
                    && $d->current_hub_id === null;

                $hasCourierCustody = ($d->latestCustodyCheckpoint?->custody_after['kind'] ?? null) === 'courier';
                $isFirstMilePreHandover = ! $hasCourierCustody && in_array($d->status, ['unassigned', 'assigned', 'assigned_pickup'], true);
                $isFinalMilePreDeparture = $d->assigned_rider_id !== null && in_array($d->status, [
                    OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN,
                    OrderStateMachineService::STATUS_ASSIGNED_TO_RIDER,
                ], true);

                $phaseHub = $isFinalMilePreDeparture
                    ? $d->destinationBayanHub
                    : ($isFirstMilePreHandover ? $d->originBayanHub : null);

                $canAuthorizeReassign = $user && ($user->isAdmin() || ($phaseHub && ($canScanByHub[$phaseHub->id] ??= $this->eligibility->canScan($user, $phaseHub))));
                $reassignRiders = [];
                if ($canAuthorizeReassign && $phaseHub) {
                    if (! array_key_exists($phaseHub->id, $ridersByHub)) {
                        $ridersByHub[$phaseHub->id] = ($activeHub && $phaseHub->id === $activeHub->id)
                            ? $eligibleRiders()
                            : $this->eligibility->riderCandidates($phaseHub)->get()->reject(fn ($profile) => in_array(strtolower(trim((string) $profile->vehicle_type)), ['closed_van', 'closed van', 'van', 'truck', 'box_truck', 'line_haul', 'cargo_van'], true))->map(fn ($profile) => [
                                'id' => $profile->user_id,
                                'name' => $profile->user?->name ?? 'Rider',
                                'assigned_barangay' => $profile->assigned_barangay,
                                'vehicle_type' => $profile->vehicle_type,
                            ])->values();
                    }
                    $reassignRiders = $ridersByHub[$phaseHub->id];
                }

                return [
                    'id' => $d->id,
                    'tracking_number' => $d->tracking_number,
                    'order_number' => $d->order?->order_number ?? 'N/A',
                    'buyer_name' => $d->order?->buyer?->name ?? 'Customer',
                    'buyer_phone' => $d->order?->buyer?->phone ?? 'N/A',
                    'pickup_store_name' => $d->pickup_store_name,
                    'pickup_address' => $d->pickup_address,
                    'pickup_latitude' => $d->pickup_latitude !== null ? (float) $d->pickup_latitude : null,
                    'pickup_longitude' => $d->pickup_longitude !== null ? (float) $d->pickup_longitude : null,
                    'delivery_address' => $d->delivery_address,
                    'destination_barangay' => $d->order?->destination_barangay ?? 'N/A',
                    'shipping_city' => $d->order?->shipping_city ?? 'N/A',
                    'destination_latitude' => $d->order?->destination_latitude !== null ? (float) $d->order->destination_latitude : null,
                    'destination_longitude' => $d->order?->destination_longitude !== null ? (float) $d->order->destination_longitude : null,
                    'status' => $d->status,
                    'delivery_type' => $d->delivery_type,
                    'destination_bin' => $workstation->recordedBin($d),
                    'current_hub' => $d->currentHub?->name ?? ($isAwaitingOriginIntake ? 'Awaiting origin hub intake' : 'In Transit'),
                    'awaiting_origin_intake' => (bool) $isAwaitingOriginIntake,
                    'items' => $d->order?->items?->map(fn ($item) => [
                        'name' => $item->product?->name ?? 'Item',
                        'quantity' => $item->quantity,
                    ])->values() ?? [],
                    'origin_hub' => $d->originBayanHub?->name,
                    'origin_hub_latitude' => $d->originBayanHub?->latitude !== null ? (float) $d->originBayanHub->latitude : null,
                    'origin_hub_longitude' => $d->originBayanHub?->longitude !== null ? (float) $d->originBayanHub->longitude : null,
                    'destination_hub' => $d->destinationBayanHub?->name ?? 'Local Hub',
                    'destination_hub_latitude' => $d->destinationBayanHub?->latitude !== null ? (float) $d->destinationBayanHub->latitude : null,
                    'destination_hub_longitude' => $d->destinationBayanHub?->longitude !== null ? (float) $d->destinationBayanHub->longitude : null,
                    'rider_name' => $d->status === OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN
                        ? ($d->assignedRider?->name ?? 'Unassigned')
                        : ($d->assignedRider?->name ?? ($d->courier?->name ?? 'Unassigned')),
                    // Before a delivery rider is assigned, the name shown is the rider who picked it up.
                    'rider_label' => $d->status === OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN
                        ? 'Delivery rider'
                        : (! $d->assignedRider && $d->courier ? 'Pickup rider' : 'Delivery rider'),
                    'first_mile_rider_name' => $d->courier?->name,
                    'final_mile_rider_name' => $d->assignedRider?->name,
                    'total_amount' => (float) ($d->order?->total_amount ?? 0),
                    'payment_method' => $d->order?->payment_method ?? 'cod',
                    'item_count' => $d->order?->items?->count() ?? 1,
                    'created_at' => $d->created_at->timezone('Asia/Manila')->format('M d, Y g:i A'),
                    'guidance' => $workstation->guidance($d, $activeHub, $user, $eligibleRiders(), $basePath, $preloadedGuidance),
                    'eta' => $etaService->present($d, $d->order, false),
                    'dispatch_delay_label' => $hasDispatchEscalations ? $d->dispatchEscalation?->dispatch_delay_label : null,
                    'dispatch_escalation_tier' => $hasDispatchEscalations ? $d->dispatchEscalation?->current_tier : null,
                    'can_reassign_first_mile' => $canAuthorizeReassign && $isFirstMilePreHandover,
                    'can_reassign_final_mile' => $canAuthorizeReassign && $isFinalMilePreDeparture,
                    'reassign_riders' => $reassignRiders,
                ];
            });
        };

        return Inertia::render('Hub/Deliveries', [
            'activeHub' => $activeHub,
            'hubs' => $hubs,
            'deliveries' => $deliveries,
            'counts' => fn () => $workstation->counts($activeHub),
            'eligibleRiders' => $eligibleRiders,
            'basePath' => $basePath,
            'canScan' => $activeHub && $user->isLogistics() && ($canScanByHub[$activeHub->id] ??= $this->eligibility->canScan($user, $activeHub)),
            'filters' => [
                'search' => $search,
                'status' => $statusFilter,
                'delivery_type' => $deliveryType,
            ],
        ]);
    }

    /**
     * Counter self-pickup workstation.
     */
    public function counter(Request $request, HubParcelWorkstationService $workstation): Response
    {
        $filters = $request->validate(['search' => 'nullable|string|max:120', 'page' => ['nullable', new AsciiPositiveInteger, 'integer', 'min:1', 'max:1000000']]);
        $user = $request->user();
        [$activeHub, $hubs] = $this->getActiveHub($request, $user);

        $search = trim($filters['search'] ?? '');
        $basePath = $request->is('hub/*') ? '/hub' : '';

        $counterParcels = $workstation->counterQueue($activeHub, $search)->latest('id')->paginate(15)
            ->appends(['search' => $search, 'hub_id' => $activeHub?->id])
            ->through(fn (Delivery $parcel) => $workstation->counterParcel($parcel, $activeHub, $user, $basePath));
        $pageParcels = $counterParcels->getCollection();

        $recentlyCollected = Delivery::with(['order.buyer'])
            ->where('delivery_type', 'hub_self_pickup')
            ->where('destination_bayan_hub_id', $activeHub?->id ?? 0)
            ->where('logistics_company_id', $activeHub?->logistics_company_id ?? 0)
            ->where('status', OrderStateMachineService::STATUS_CUSTOMER_COLLECTED)
            ->whereHas('pickupClaim', fn ($claim) => $claim->where('status', 'collected')->whereNotNull('consumed_at'))
            ->with('pickupClaim')
            ->withMax('pickupClaim', 'consumed_at')
            ->orderByDesc('pickup_claim_max_consumed_at')
            ->latest('id')
            ->limit(25)
            ->get()
            ->filter(fn (Delivery $parcel) => app(PickupClaimService::class)->hasCollectionEvidence($parcel))
            ->take(5)
            ->map(fn ($d) => [
                'id' => $d->id,
                'tracking_number' => $d->tracking_number,
                'buyer_name' => $d->order?->buyer?->name ?? 'Customer',
                'collected_at' => $d->pickupClaim->consumed_at->diffForHumans(),
            ])->values();

        return Inertia::render('Hub/CounterPickup', [
            'activeHub' => $activeHub,
            'hubs' => $hubs,
            'counterParcels' => $counterParcels,
            'requestToken' => (string) Str::uuid(),
            'canConfigureHours' => $activeHub && $this->eligibility->isCompanyManager($request->user(), $activeHub->logistics_company_id),
            'recentlyCollected' => $recentlyCollected,
            'search' => $search,
            'basePath' => $basePath,
            'canScan' => $activeHub && $user->isLogistics() && $this->eligibility->canScan($user, $activeHub),
            'counterCounts' => [
                'shown' => $pageParcels->count(),
                'ready' => $pageParcels->where('guidance.ready_for_collection', true)->count(),
                'blocked' => $pageParcels->where('guidance.ready_for_collection', false)->count(),
            ],
        ]);
    }

    /**
     * Switch current operating facility session.
     */
    public function switchHub(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'hub_id' => 'required|integer|exists:logistics_hubs,id',
        ]);

        $user = $request->user();
        [, $accessibleHubs] = $this->getActiveHub($request, $user);

        abort_unless($user && $this->eligibility->isCompanyManager($user), 403, 'Only a company manager can change the working facility.');

        $hub = $accessibleHubs->firstWhere('id', (int) $validated['hub_id']);
        abort_unless($hub, 403, 'You cannot access this facility.');

        session(['active_hub_id' => $hub->id]);

        $basePath = $request->is('hub/*') ? '/hub' : '';
        $previous = parse_url(url()->previous());
        $path = $previous['path'] ?? '';
        $pages = array_map(fn ($page) => $basePath.'/'.$page, ['dashboard', 'network', 'fleet', 'deliveries', 'scan', 'counter', 'manifests']);
        $query = [];
        if (($previous['host'] ?? $request->getHost()) === $request->getHost() && in_array($path, $pages, true)) {
            parse_str($previous['query'] ?? '', $query);
        } else {
            $path = $basePath.'/dashboard';
        }
        // An old explicit hub filter must not immediately undo the new session selection.
        $query['hub_id'] = $hub->id;
        unset($query['page']);

        return redirect($path.'?'.http_build_query($query))->with('success', "Active facility switched to {$hub->name} ({$hub->code}).");
    }

    /**
     * Mobile-first PWA Scan Station workstation.
     */
    public function scanStation(Request $request, HubParcelWorkstationService $workstation): Response
    {
        $user = $request->user();
        abort_unless($user?->isLogistics(), 403, 'Platform administrators may audit logistics but cannot operate a scan station.');
        [$activeHub, $hubs] = $this->getActiveHub($request, $user);

        abort_unless($activeHub, 403, 'No active facility is assigned to this account.');
        abort_unless($this->eligibility->canScan($user, $activeHub), 403, 'An active handler assignment is required for floor scans.');
        $basePath = $request->is('hub/*') ? '/hub' : '';

        // Recent scans at this hub
        $recentScans = DeliveryCheckpoint::with(['delivery.order.buyer', 'delivery.destinationBayanHub', 'scannedBy'])
            ->where('hub_id', $activeHub->id)
            ->whereHas('delivery', fn ($query) => $query->where('logistics_company_id', $activeHub->logistics_company_id))
            ->latest()
            ->limit(15)
            ->get()
            ->map(function ($cp) use ($workstation) {
                return [
                    'id' => $cp->id,
                    'tracking_number' => $cp->delivery?->tracking_number ?? $cp->barcode_scanned,
                    'checkpoint_type' => $cp->checkpoint_type,
                    'location_name' => $cp->location_name,
                    'notes' => $cp->notes,
                    'scanned_by' => $cp->scannedBy?->name ?? 'Floor Scanner',
                    'created_at' => $cp->created_at->toIso8601String(),
                    'status' => $cp->delivery?->status ?? 'in_transit',
                    'delivery_type' => $cp->delivery?->delivery_type ?? 'doorstep',
                    'destination_bin' => $workstation->recordedBin($cp->delivery),
                    'buyer_name' => $cp->delivery?->order?->buyer?->name ?? 'Customer',
                ];
            });

        // Pickup riders leave the parcel in PICKED_UP until the origin hub
        // operator confirms physical receipt. Show that handoff queue here so
        // the Los Baños workstation can immediately find the parcel to scan.
        $pendingOriginIntake = Delivery::with(['order.buyer', 'order.items.product', 'assignedRider', 'courier'])
            ->where('logistics_company_id', $activeHub->logistics_company_id)
            ->where('origin_bayan_hub_id', $activeHub->id)
            ->whereNull('current_hub_id')
            ->where('status', OrderStateMachineService::STATUS_PICKED_UP)
            ->latest('updated_at')
            ->limit(20)
            ->get()
            ->map(fn (Delivery $delivery) => [
                'id' => $delivery->id,
                'tracking_number' => $delivery->tracking_number,
                'order_number' => $delivery->order?->order_number,
                'buyer_name' => $delivery->order?->buyer?->name ?? 'Customer',
                'rider_name' => $delivery->courier?->name ?? $delivery->assignedRider?->name ?? 'Pickup rider',
                'item_names' => $delivery->order?->items?->map(fn ($item) => $item->product?->name ?? 'Item')->values() ?? [],
                'updated_at' => $delivery->updated_at->diffForHumans(),
            ])
            ->values();

        // Parcels staged or waiting at this hub for counter self-pickup
        $counterQueue = $workstation->counterQueue($activeHub);
        $counterTotal = (clone $counterQueue)->count();
        $counterPickups = $counterQueue->latest('id')->limit(20)->get()
            ->map(fn (Delivery $parcel) => $workstation->counterParcel($parcel, $activeHub, $user, $basePath));

        // Quick stats for active hub
        $stats = [
            'parcels_in_hub' => $activeHub ? Delivery::query()->where('logistics_company_id', $activeHub->logistics_company_id)->where('current_hub_id', $activeHub->id)->whereNotIn('status', ['delivered', 'customer_collected', 'cancelled'])->count() : 0,
            'ready_pickup' => $workstation->stagedCounterCount($activeHub),
            'dispatched_today' => $activeHub ? DeliveryCheckpoint::where('hub_id', $activeHub->id)
                ->whereHas('delivery', fn ($query) => $query->where('logistics_company_id', $activeHub->logistics_company_id))
                ->whereIn('checkpoint_type', [
                    OrderStateMachineService::STATUS_IN_TRANSIT_TO_MOTHER_HUB,
                    OrderStateMachineService::STATUS_IN_TRANSIT_TO_DEST_HUB,
                    OrderStateMachineService::STATUS_OUT_FOR_DELIVERY,
                ])
                ->whereDate('created_at', today())
                ->count() : 0,
        ];

        $corridorStaging = $activeHub
            ? app(FleetDispatchEngine::class)->corridorStagingSummary($activeHub)
            : collect();

        return Inertia::render('Hub/ScanStation', [
            'activeHub' => $activeHub,
            'hubs' => $hubs,
            'recentScans' => $recentScans,
            'pendingOriginIntake' => $pendingOriginIntake,
            'counterPickups' => $counterPickups,
            'counterTotal' => $counterTotal,
            'basePath' => $basePath,
            'stats' => $stats,
            'corridorStaging' => $corridorStaging,
        ]);
    }

    /**
     * Real-time freight accumulation and automated vehicle sizing for outbound corridors.
     */
    public function corridorStaging(Request $request, FleetDispatchEngine $dispatchEngine): JsonResponse
    {
        abort_unless($request->user()?->isLogistics(), 403, 'Only logistics operators may query corridor staging.');
        [$hub] = $this->getActiveHub($request, $request->user());
        abort_unless($hub, 404, 'No active facility found.');

        $corridors = $dispatchEngine->corridorStagingSummary($hub);

        return response()->json([
            'success' => true,
            'hub' => $hub->only(['id', 'name', 'code', 'tier']),
            'corridors' => $corridors,
        ]);
    }

    /**
     * Floor handler barcode intake with dynamic routing prompts (alias for workstation scan).
     */
    public function scan(Request $request): JsonResponse|RedirectResponse
    {
        return $this->scanIntake($request);
    }

    /**
     * Floor handler barcode intake with dynamic routing prompts.
     */
    public function scanIntake(Request $request): JsonResponse|RedirectResponse
    {
        abort_unless($request->user()?->isLogistics(), 403, 'Only logistics operators may scan parcel custody.');

        $inputs = app(WaybillScanInputService::class);
        $request->merge($inputs->normalize($request->only(['barcode', 'notes', 'action', 'expected_status']), allowTrackingUrl: true));
        $validated = $request->validate([
            'barcode' => $inputs->barcodeRules(),
            'hub_id' => ['bail', 'nullable', new AsciiPositiveInteger, 'integer', 'exists:logistics_hubs,id'],
            'location_barcode' => ['nullable', 'string', 'max:100'],
            'notes' => $inputs->notesRules(),
            'mode' => 'nullable|in:inspect,confirm',
            'continuous' => 'prohibited',
            'auto_advance' => 'prohibited',
            'action' => ['required_if:mode,confirm', 'nullable', 'string', 'max:100', 'not_in:AUTO_PROGRESS', 'regex:/\A[A-Z_]+\z/'],
            'expected_status' => ['required_if:mode,confirm', 'nullable', 'string', 'max:100', 'regex:/\A[a-z_]+\z/'],
            'attempt_reference' => ['nullable', 'string', 'max:64'],
            'route_reference' => ['nullable', 'string', 'max:64'],
            'claim_reference' => ['nullable', 'string', 'max:64'],
            'actor_id' => ['prohibited'], 'operator_id' => ['prohibited'], 'scanned_by_id' => ['prohibited'],
            'custody_before' => ['prohibited'], 'custody_after' => ['prohibited'],
        ]);

        $barcode = trim($validated['barcode']);
        [$hub] = $this->getActiveHub($request, $request->user());
        abort_unless($hub && $this->eligibility->canScan($request->user(), $hub), 403, 'An active handler assignment is required for floor scans.');
        if (($validated['mode'] ?? 'inspect') === 'confirm') {
            abort_unless($this->eligibility->canIntake($request->user(), $hub), 403, 'Your current hub job role is Pack & Dispatch only. Ask a manager to switch your role to Entry / Intake.');
        }
        if (str_starts_with($barcode, 'BRT-')) {
            $return = BuyerReturnParcel::where('barcode', $barcode)->first();
            abort_unless($return && $return->logistics_company_id === $hub->logistics_company_id, 404, 'This return barcode is not expected in your facility scope.');
            abort_unless(($validated['mode'] ?? 'inspect') === 'inspect', 409,
                'Open the buyer return to record its required intake or actual manifest receipt. This scan only identifies it.');
            if ($loss = app(ShipmentLossCustody::class)->authority($return)) {
                $salvaged = app(ShipmentLossCustody::class)->releasedReconciliation($return)?->outcome_path === 'already_settled_salvage';

                return $this->operationError($request, $salvaged ? ShipmentLossCustody::SALVAGE_HOLD : ShipmentLossCustody::HOLD, 409,
                    ['recovery_url' => '/loss-found/'.$loss->id.'?hub_id='.$hub->id]);
            }
            try {
                $recovery = app(BuyerReturnRecoveryService::class)->observe($request->user(), $return, $hub);
            } catch (DomainException $error) {
                return $this->scanResponse(['success' => false, 'confirmed' => false, 'message' => $error->getMessage()], 409);
            }
            if ($recovery) {
                return $this->scanResponse(['success' => true, 'confirmed' => false,
                    'message' => 'This return has an unexpected-hub review. Open its recovery for the actual authorized intake and next transfer.',
                    'return_case' => ['reference' => $return->returnCase->reference, 'barcode' => $return->barcode,
                        'href' => '/buyer-return-recoveries/'.$recovery->id, 'status' => $return->returnCase->status]]);
            }
            abort_unless(in_array($hub->id, $return->hub_ids, true), 404, 'This return barcode is not expected in your facility scope.');

            return $this->scanResponse(['success' => true, 'confirmed' => false,
                'message' => 'Buyer return identified. Open its case for the actual intake, manifest or seller-collection step.',
                'return_case' => ['reference' => $return->returnCase->reference, 'barcode' => $return->barcode,
                    'href' => '/buyer-returns/'.$return->buyer_return_case_id, 'status' => $return->returnCase->status]]);
        }
        if (str_starts_with($barcode, 'BAG-') || str_starts_with($barcode, 'RMB-')) {
            return $this->handleMotherBagScan($request, $barcode, $hub, $validated);
        }
        $lookup = app(HubBatchScanService::class)->findUniqueDelivery($barcode);
        if ($lookup['ambiguous'] ?? false) {
            throw ValidationException::withMessages(['barcode' => 'This code matches more than one parcel and needs review. Use its unique tracking barcode.']);
        }
        $delivery = $lookup['delivery'];

        if (! $delivery) {
            if ($request->wantsJson()) {
                return response()->json([
                    'success' => false,
                    'error' => "Parcel #{$barcode} not found in logistics registry.",
                ], 404);
            }

            return back()->with('error', "Parcel #{$barcode} not found in logistics registry.");
        }

        if (! $hub || $hub->logistics_company_id !== $delivery->logistics_company_id) {
            return $this->operationError($request, 'This parcel is outside the active facility company.', 403);
        }

        if ($loss = app(ShipmentLossCustody::class)->authority($delivery)) {
            $salvaged = app(ShipmentLossCustody::class)->releasedReconciliation($delivery)?->outcome_path === 'already_settled_salvage';

            return $this->operationError($request, $salvaged ? ShipmentLossCustody::SALVAGE_HOLD : ShipmentLossCustody::HOLD, 409,
                ['recovery_url' => '/loss-found/'.$loss->id.'?hub_id='.$hub->id]);
        }

        $routingEngine = app(LogisticsRoutingEngine::class);

        // Anti-backhaul guard: Prevent parcels from being dispatched or routed backward
        $backhaulTarget = $request->filled('destination_hub_id')
            ? LogisticsHub::find($request->input('destination_hub_id'))
            : null;

        if ($backhaulTarget && ($backhaulError = $routingEngine->validateBackhaul($delivery, $backhaulTarget, $delivery->currentHub ?? $hub))) {
            return $this->operationError($request, $backhaulError, 422, [
                'sound' => 'buzz',
                'errors' => [
                    'barcode' => [$backhaulError],
                    'destination_hub_id' => [$backhaulError],
                ],
            ]);
        }

        // Two-Way Location Scan Verification (Poka-Yoke Mode)
        $locationBarcode = filled($validated['location_barcode'] ?? null) ? trim((string) $validated['location_barcode']) : null;
        if ($locationBarcode) {
            $nextHop = $routingEngine->computeNextHop($delivery, $hub);
            $nextHopBin = $nextHop['recommended_bin'] ?? null;
            $assignedBin = $delivery->destination_bin;
            $isDestStation = ($hub->id === $delivery->destination_bayan_hub_id);
            $expectedBin = $isDestStation
                ? ($assignedBin ?: ($nextHopBin ?: 'LOC-BIN-01'))
                : ($nextHopBin ?: ($assignedBin ?: 'LOC-BIN-01'));

            $clean = fn (?string $val) => strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $val));
            $targetClean = $clean($locationBarcode);

            $matches = false;
            foreach (array_filter([$expectedBin, $assignedBin, $nextHopBin]) as $candidate) {
                if (strcasecmp(trim($locationBarcode), trim($candidate)) === 0 || $targetClean === $clean($candidate)) {
                    $matches = true;
                    break;
                }
            }

            if (! $matches) {
                $misSortMessage = "Mis-sort Error: Expected slotting into {$expectedBin}, but scanned {$locationBarcode}. Please place parcel in the correct bin.";

                return $this->operationError($request, $misSortMessage, 422, [
                    'sound' => 'buzz',
                    'errors' => [
                        'location_barcode' => [$misSortMessage],
                    ],
                ]);
            }
        }
        if ($misroute = app(MisrouteTrapService::class)->inspect($delivery, $hub, $request->user())) {
            $observation = app(ParcelRecoveryService::class)->observations($request->user())
                ->where('hub_id', $hub->id)->where('payload->scanner_misroute', true)
                ->where('payload->delivery_id', $delivery->id)->latest('id')->first();

            return $this->operationError($request, $misroute, 409, [
                'recovery_url' => $observation ? route('hub.parcel-recovery.show', $observation, absolute: false) : null,
            ]);
        }
        $prompt = $routingEngine->getDynamicScanPrompt($delivery, $hub);
        $alreadyReceived = $delivery->status === OrderStateMachineService::STATUS_ARRIVED_AT_ORIGIN_HUB
            && DeliveryCheckpoint::where('delivery_id', $delivery->id)->where('hub_id', $hub->id)
                ->where('checkpoint_type', OrderStateMachineService::STATUS_ARRIVED_AT_ORIGIN_HUB)->exists();

        if ($prompt['action'] === 'INSPECT_WAYBILL' && (($validated['mode'] ?? 'inspect') === 'confirm'
            || ! app(HubParcelWorkstationService::class)->registry($hub)->whereKey($delivery->id)->exists())) {
            return $this->operationError(
                $request,
                'This parcel is not expected at the active facility for its current custody state.',
                409
            );
        }

        if (($validated['mode'] ?? 'inspect') !== 'confirm') {
            $requiresConfirmation = ! in_array($prompt['action'], ['AWAIT_BARANGAY_SORT', 'AWAIT_RETRY_REVIEW', 'AWAIT_SELLER_RECEIPT', 'AWAIT_RETURN_REVIEW', 'AWAIT_BUYER_PICKUP', 'INSPECT_WAYBILL'], true);

            return $this->scanResponse($this->scanPayload(
                delivery: $delivery,
                hub: $hub,
                prompt: $prompt,
                message: $requiresConfirmation
                    ? 'Waybill verified. Confirm the displayed custody action to continue.'
                    : 'Waybill verified. Use the destination sorting action to continue.',
                requiresConfirmation: $requiresConfirmation,
                alreadyReceived: $alreadyReceived,
                scannedLocation: $locationBarcode,
                actor: $request->user()
            ));
        }

        $requestedAction = strtoupper(trim($validated['action']));
        $expectedStatus = strtolower(trim($validated['expected_status']));
        $targetStatus = $this->scanTargetForAction($requestedAction);

        if (! $targetStatus) {
            return $this->operationError($request, 'The requested scan action is not a recognized custody handoff.', 422);
        }

        if (! in_array($requestedAction, ['RECEIVE_FAILED_DELIVERY', 'RELEASE_APPROVED_RETRY', 'STAGE_SELLER_RETURN', 'STAGE_FOR_PICKUP', 'START_EXPIRED_PICKUP_RETURN'], true)
            && $delivery->status === $expectedStatus && ($prompt['action'] !== $requestedAction || $prompt['next_status'] !== $targetStatus)) {
            return $this->operationError($request, 'The scan instruction no longer matches the parcel route. Scan the waybill again.', 409);
        }

        // Bagging already chooses the next hub. Sorting a parcel that is inside an open or sealed bag would change
        // its packed custody and stop the bag from sealing or leaving, so the bag stands in for the sort.
        if ($requestedAction === 'SORT_TO_LINE_HAUL' && MotherBagParcel::where('active_delivery_id', $delivery->id)
            ->whereHas('bag', fn ($bag) => $bag->whereIn('status', ['open', 'sealed']))->exists()) {
            return $this->operationError($request, 'This parcel is already in a Mother Bag for its next hub, so it needs no separate sort.', 409);
        }

        $stateMachine = app(OrderStateMachineService::class);

        try {
            $recovery = app(DeliveryRecoveryService::class);
            $updatedDelivery = match ($requestedAction) {
                'RECEIVE_NEXT_MOTHER_HUB', 'RECEIVE_NEXT_BAYAN_HUB' => app(HubScanTransferService::class)
                    ->receive($delivery, $request->user(), $hub, $barcode, $expectedStatus, $validated['notes'] ?? null),
                'STAGE_FOR_PICKUP' => app(PickupClaimService::class)->stage($delivery, $request->user(), $hub, $barcode, $expectedStatus),
                'START_EXPIRED_PICKUP_RETURN' => app(PickupClaimService::class)->beginReturn($delivery, $request->user(), $hub, $barcode, $expectedStatus, $validated['claim_reference'] ?? ''),
                'STAGE_SELLER_RETURN' => app(DeliveryReturnService::class)->stage($delivery, $request->user(), $hub, $barcode, $expectedStatus, $validated['route_reference'] ?? ''),
                'RECEIVE_FAILED_DELIVERY' => $recovery->receive($delivery, $request->user(), $hub, $barcode, $expectedStatus, $validated['attempt_reference'] ?? ''),
                'RECEIVE_AT_MOTHER_HUB', 'RECEIVE_AT_DESTINATION_HUB' => $this->receiveOnArrivingManifest($delivery, $request->user(), $hub, $barcode, $validated['notes'] ?? null),
                'RELEASE_APPROVED_RETRY' => $recovery->beginRetry($delivery, $request->user(), $hub, $barcode, $expectedStatus, $validated['attempt_reference'] ?? ''),
                default => $stateMachine->transition(
                    delivery: $delivery,
                    targetStatus: $targetStatus,
                    actor: $request->user(),
                    scanMetadata: [
                        'hub_id' => $hub?->id,
                        'barcode' => $barcode,
                        'location_name' => $hub ? "{$hub->name} ({$hub->code})" : 'Sorting Hub Terminal',
                        'facility_code' => $hub?->code,
                        'scan_action' => $requestedAction,
                        'expected_status' => $expectedStatus,
                        'notes' => $validated['notes'] ?? "Floor Scan: {$requestedAction}",
                    ]
                ),
            };
        } catch (DomainException $exception) {
            return $this->operationError($request, $exception->getMessage(), 409);
        }

        $updatedDelivery->load([
            'order.items.product',
            'order.buyer',
            'originBayanHub',
            'originMotherHub',
            'destinationBayanHub',
            'destinationMotherHub',
            'currentHub',
        ]);
        $nextPrompt = $routingEngine->getDynamicScanPrompt($updatedDelivery, $hub);
        $requiresNextConfirmation = ! in_array($nextPrompt['action'], [
            'AWAIT_BARANGAY_SORT',
            'AWAIT_RETRY_REVIEW',
            'AWAIT_BUYER_PICKUP',
            'AWAIT_SELLER_RECEIPT',
            'AWAIT_RETURN_REVIEW',
            'INSPECT_WAYBILL',
        ], true);

        $payload = $this->scanPayload(
            delivery: $updatedDelivery,
            hub: $hub,
            prompt: $nextPrompt,
            message: $requiresNextConfirmation
                ? "Custody action recorded for parcel #{$delivery->tracking_number}. The next facility action is ready."
                : "Custody action recorded for parcel #{$delivery->tracking_number}.",
            requiresConfirmation: $requiresNextConfirmation,
            confirmed: true,
            alreadyReceived: $alreadyReceived && $requestedAction === 'RECEIVE_FROM_PICKUP_RIDER',
            scannedLocation: $locationBarcode,
            actor: $request->user()
        );

        if ($request->wantsJson()) {
            return $this->scanResponse($payload);
        }

        return back()->with('scan_result', $payload);
    }

    /**
     * One scan receives a parcel that arrived on a manifest at this hub, so phone-only intake workers can finish
     * receipt without the Manifests screen. The manifest service keeps every rule (opened Mother Bag, route, custody);
     * once the last parcel is in and nothing is disputed, the manifest closes so the next handover can start.
     */
    private function receiveOnArrivingManifest(Delivery $delivery, User $actor, LogisticsHub $hub, string $barcode, ?string $notes): Delivery
    {
        if (! app(LogisticsEligibilityService::class)->canIntake($actor, $hub)) {
            throw new DomainException('Your hub job is Bagging & dispatch only. Ask your hub to give you Intake to receive parcels.');
        }
        $member = LogisticsManifestParcel::where('active_delivery_id', $delivery->id)->where('included', true)->whereNull('received_at')
            ->whereHas('manifest', fn ($query) => $query->where('destination_hub_id', $hub->id)->where('status', 'dispatched'))
            ->with('manifest')->first();
        if (! $member) {
            throw new DomainException('This parcel is not on a manifest arriving at this hub. Check its route before receiving it.');
        }
        $manifests = app(LogisticsManifestService::class);
        $manifests->command($member->manifest, $actor, 'receive', ['version' => $member->manifest->version,
            'request_token' => (string) Str::uuid(), 'barcode' => $barcode, 'notes' => $notes]);
        $manifest = $member->manifest->fresh();
        if ($manifest->status === 'received') {
            try {
                $manifests->command($manifest, $actor, 'close', ['version' => $manifest->version, 'request_token' => (string) Str::uuid()]);
            } catch (DomainException|ValidationException|AuthorizationException) {
                // A disputed or incomplete manifest stays open for its review on the Manifests screen.
            }
        }

        return $delivery->fresh();
    }

    /**
     * Explicit 1-scan direct confirmation or offline/burst batch scan replay.
     */
    public function scanBatch(Request $request, HubBatchScanService $batchService): JsonResponse
    {
        abort_unless($request->user()?->isLogistics(), 403, 'Only logistics operators may scan parcel custody.');

        $inputs = app(WaybillScanInputService::class);
        $rawItems = is_array($request->input('items')) ? $request->input('items') : [];
        $normalizedItems = array_map(function ($item) use ($inputs) {
            if (! is_array($item)) {
                return $item;
            }
            $normalized = $inputs->normalize([
                'barcode' => $item['barcode'] ?? null,
                'action' => $item['expected_action'] ?? null,
                'notes' => $item['notes'] ?? null,
            ], allowTrackingUrl: true);

            return array_merge($item, [
                'barcode' => $normalized['barcode'] ?? ($item['barcode'] ?? null),
                'expected_action' => $normalized['action'] ?? ($item['expected_action'] ?? null),
                'notes' => $normalized['notes'] ?? ($item['notes'] ?? null),
            ]);
        }, $rawItems);

        $topNormalized = $inputs->normalize([
            'notes' => $request->input('notes'),
            'action' => $request->input('pinned_action'),
        ]);
        $request->merge([
            'notes' => $topNormalized['notes'] ?? $request->input('notes'),
            'pinned_action' => $topNormalized['action'] ?? $request->input('pinned_action'),
            'items' => $normalizedItems,
        ]);

        $validated = $request->validate([
            'hub_id' => ['bail', 'nullable', new AsciiPositiveInteger, 'integer', 'exists:logistics_hubs,id'],
            'direct_mode' => ['nullable', 'boolean'],
            'pinned_action' => ['nullable', 'string', 'max:100', 'not_in:AUTO_PROGRESS', 'regex:/\A[A-Z_]+\z/'],
            'notes' => $inputs->notesRules(),
            'continuous' => ['prohibited'],
            'auto_advance' => ['prohibited'],
            'actor_id' => ['prohibited'],
            'operator_id' => ['prohibited'],
            'scanned_by_id' => ['prohibited'],
            'custody_before' => ['prohibited'],
            'custody_after' => ['prohibited'],
            'items' => ['required', 'array', 'min:1', 'max:'.HubBatchScanService::MAX_BATCH_SIZE],
            'items.*.barcode' => ['required', 'string', 'max:255'],
            'items.*.request_token' => ['required', 'uuid'],
            'items.*.location_barcode' => ['nullable', 'string', 'max:100'],
            'items.*.expected_action' => ['nullable', 'string', 'max:100', 'not_in:AUTO_PROGRESS', 'regex:/\A[A-Z_]+\z/'],
            'items.*.notes' => $inputs->notesRules(),
            'items.*.client_scanned_at' => ['nullable', 'date'],
            'items.*.continuous' => ['prohibited'],
            'items.*.auto_advance' => ['prohibited'],
            'items.*.actor_id' => ['prohibited'],
            'items.*.operator_id' => ['prohibited'],
            'items.*.scanned_by_id' => ['prohibited'],
        ]);

        [$hub] = $this->getActiveHub($request, $request->user());
        abort_unless($hub && $this->eligibility->canScan($request->user(), $hub), 403, 'An active handler assignment is required for floor scans.');
        abort_unless($this->eligibility->canIntake($request->user(), $hub), 403, 'Your current hub job role is Pack & Dispatch only. Ask a manager to switch your role to Entry / Intake.');

        $sourceChannel = $request->is('api/v1/logistics/*') ? 'api' : 'web';
        $result = $batchService->processBatch($request->user(), $hub, $validated, $sourceChannel);

        $firstItem = $result['items'][0] ?? null;
        if (($validated['direct_mode'] ?? false)
            && count($result['items']) === 1
            && is_array($firstItem)
            && in_array($firstItem['outcome'] ?? null, ['confirmed', 'duplicate_replay'], true)
            && ! empty($firstItem['delivery_id'])) {
            $updatedDelivery = Delivery::with([
                'order.items.product',
                'order.buyer',
                'originBayanHub',
                'originMotherHub',
                'destinationBayanHub',
                'destinationMotherHub',
                'currentHub',
            ])->find($firstItem['delivery_id']);

            if ($updatedDelivery) {
                $nextPrompt = app(LogisticsRoutingEngine::class)->getDynamicScanPrompt($updatedDelivery, $hub);
                $requiresNextConfirmation = ! in_array($nextPrompt['action'], HubBatchScanService::NON_CONFIRMABLE_ACTIONS, true);
                $result['scan_result'] = $this->scanPayload(
                    delivery: $updatedDelivery,
                    hub: $hub,
                    prompt: $nextPrompt,
                    message: $firstItem['outcome'] === 'duplicate_replay'
                        ? "Replay verified for parcel #{$updatedDelivery->tracking_number}."
                        : ($requiresNextConfirmation
                            ? "Custody action recorded for parcel #{$updatedDelivery->tracking_number}. The next facility action is ready."
                            : "Custody action recorded for parcel #{$updatedDelivery->tracking_number}."),
                    requiresConfirmation: $requiresNextConfirmation,
                    confirmed: true,
                    scannedLocation: filled($validated['items'][0]['location_barcode'] ?? null)
                        ? trim((string) $validated['items'][0]['location_barcode'])
                        : null,
                    actor: $request->user(),
                );
            }
        }

        return $this->scanResponse($result);
    }

    private function scanPayload(
        Delivery $delivery,
        LogisticsHub $hub,
        array $prompt,
        string $message,
        bool $requiresConfirmation,
        bool $confirmed = false,
        bool $alreadyReceived = false,
        ?string $scannedLocation = null,
        ?User $actor = null
    ): array {
        $actor ??= request()->user();
        $delivery->loadMissing(['order.items.product', 'order.buyer', 'currentHub', 'courier', 'assignedRider', 'latestCustodyCheckpoint', 'latestOriginalCheckpoint', 'pickupClaim']);
        $base = request()->is('hub/*', 'api/v1/logistics/*') ? '/hub' : '';
        $riders = $delivery->status === 'sorted_to_barangay_bin' && $delivery->delivery_type === 'doorstep'
            ? $this->eligibility->riderCandidates($hub)->get()->map(fn ($profile) => ['id' => $profile->user_id, 'assigned_barangay' => $profile->assigned_barangay]) : collect();
        $workstation = app(HubParcelWorkstationService::class);
        $guidance = $actor
            ? $workstation->guidance($delivery, $hub, $actor, $riders, $base)
            : ['action' => 'scan', 'can_act' => true, 'next_step' => $message, 'responsible' => 'Logistics Handler', 'blocker' => null, 'href' => null];
        $registryUrl = $workstation->registry($hub)->whereKey($delivery->id)->exists()
            ? $base.'/deliveries?hub_id='.$hub->id.'&search='.rawurlencode($delivery->tracking_number) : null;
        if (app(HandoverHoldService::class)->held($delivery)) {
            $prompt = ['action' => 'AWAIT_HANDOVER_RECOVERY', 'prompt' => 'Complete supervised handover recovery before an ordinary scan.', 'next_status' => $delivery->status, 'color' => 'amber'];
        }
        if (in_array($guidance['action'], ['counter', 'sort', 'assign'], true) && $guidance['href']) {
            $guidance['href'] .= '&search='.rawurlencode($delivery->tracking_number);
        }
        $custodyHub = $delivery->currentHub;
        $requiresManifest = in_array($prompt['action'], ['DISPATCH_TO_FEEDER', 'DISPATCH_LINE_HAUL', 'DISPATCH_RETURN_MANIFEST', 'RECEIVE_RETURN_MANIFEST'], true);
        $canConfirm = $requiresConfirmation && ! $requiresManifest && $guidance['can_act'] && $guidance['action'] === 'scan';
        $routingEngine = app(LogisticsRoutingEngine::class);
        $nextHop = $routingEngine->computeNextHop($delivery, $hub);
        $forwardTarget = $routingEngine->forwardSortTarget($delivery, $hub);

        $dispatchEngine = app(FleetDispatchEngine::class);
        $dws = $dispatchEngine->getDwsProfile($delivery, $hub);
        $motherBagSlotting = null;
        if ($forwardTarget && $forwardTarget['id'] !== $hub->id) {
            $destHub = LogisticsHub::find($forwardTarget['id']);
            if ($destHub) {
                $motherBagSlotting = $dispatchEngine->previewMotherBagSlotting($delivery, $hub, $destHub);
            }
        }

        return [
            'success' => true,
            'message' => $alreadyReceived ? 'Already received at this hub. The original intake time is unchanged. '.$guidance['next_step'].'.'
                : (! $confirmed && ! $canConfirm ? 'Waybill verified. '.$guidance['next_step'].'.' : $message),
            'scan_evidence' => app(ParcelScanEvidenceService::class)->summary($delivery),
            'already_received' => $alreadyReceived,
            'confirmed' => $confirmed,
            'next_hop' => $nextHop,
            'location_verified' => $scannedLocation !== null,
            'scanned_location' => $scannedLocation,
            'prompt' => [
                ...$prompt,
                'expected_status' => $delivery->status,
                'requires_confirmation' => $canConfirm,
                'manifest_url' => $requiresManifest ? $base.'/manifests?hub_id='.$hub->id : null,
            ],
            'delivery' => [
                'id' => $delivery->id,
                'tracking_number' => $delivery->tracking_number,
                'status' => $delivery->status,
                'delivery_type' => $delivery->delivery_type,
                'destination_bin' => app(HubParcelWorkstationService::class)->recordedBin($delivery),
                'next_hop' => $nextHop,
                'location_verified' => $scannedLocation !== null,
                'scanned_location' => $scannedLocation,
                'guidance' => $guidance,
                'registry_url' => $registryUrl,
                'routing_target' => $forwardTarget,
                'dws' => $dws,
                'mother_bag_slotting' => $motherBagSlotting,
                'assigned_rider' => $delivery->assignedRider ? [
                    'id' => $delivery->assignedRider->id,
                    'name' => $delivery->assignedRider->name,
                ] : null,
                'can_auto_progress' => false,
                'current_hub' => $custodyHub ? [
                    'id' => $custodyHub->id,
                    'name' => $custodyHub->name,
                    'code' => $custodyHub->code,
                    'tier' => $custodyHub->tier,
                ] : null,
                'buyer' => [
                    'name' => $delivery->order?->buyer?->name ?? 'Customer',
                    'phone' => $delivery->order?->buyer?->phone ?? 'N/A',
                    'barangay' => $delivery->order?->destination_barangay ?? 'N/A',
                    'city' => $delivery->order?->shipping_city ?? 'N/A',
                    'landmark' => $delivery->order?->landmark,
                ],
                'order' => [
                    'order_number' => $delivery->order?->order_number,
                    'total_amount' => (float) ($delivery->order?->total_amount ?? 0),
                    'payment_method' => $delivery->order?->payment_method ?? 'cod',
                    'items' => $delivery->order?->items?->map(fn ($item) => [
                        'name' => $item->product?->name ?? 'Item',
                        'quantity' => $item->quantity,
                        'price' => (float) $item->price,
                    ]) ?? [],
                ],
            ],
        ];
    }

    private function scanResponse(array $payload, int $status = 200): JsonResponse
    {
        return response()
            ->json($payload, $status)
            ->withHeaders([
                'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
                'Pragma' => 'no-cache',
            ]);
    }

    private function scanTargetForAction(string $action): ?string
    {
        return HubBatchScanService::targetStatusForAction($action);
    }

    /**
     * Bayan Hub customer counter self-pickup handover.
     */
    public function releasePickup(Request $request): JsonResponse|RedirectResponse
    {
        abort_unless($request->user()?->isLogistics(), 403, 'Only logistics operators may release counter parcels.');

        $inputs = app(WaybillScanInputService::class);
        $request->merge($inputs->normalize($request->only(['barcode', 'notes'])));
        $validated = $request->validate(['barcode' => $inputs->barcodeRules(),
            'hub_id' => ['required', new AsciiPositiveInteger, 'integer', 'exists:logistics_hubs,id']]);

        [$activeHub] = $this->getActiveHub($request, $request->user());
        abort_unless($activeHub && $this->eligibility->canScan($request->user(), $activeHub), 403, 'An active handler assignment is required for counter release.');
        $barcode = trim($validated['barcode']);
        $delivery = Delivery::with(['order.buyer', 'order.items.product'])
            ->where('tracking_number', $barcode)
            ->first();

        if (! $delivery) {
            if ($request->wantsJson()) {
                return response()->json(['success' => false, 'error' => "Parcel #{$barcode} not found."], 404);
            }

            return back()->with('error', "Parcel #{$barcode} not found.");
        }

        [$hub] = $this->getActiveHub($request, $request->user());
        if (
            ! $hub
            || $hub->logistics_company_id !== $delivery->logistics_company_id
            || $hub->id !== $delivery->destination_bayan_hub_id
        ) {
            return $this->operationError($request, 'This parcel is outside the active counter facility.', 403);
        }

        try {
            $result = app(PickupClaimService::class)->release($delivery, $request->user(), $hub,
                $request->only(['barcode', 'claim_code', 'buyer_id', 'recipient_name', 'identity_confirmed', 'request_token', 'notes', 'cash_received', 'change_given', 'cash_confirmed']));
        } catch (DomainException $error) {
            return $request->expectsJson() ? response()->json(['success' => false, 'message' => $error->getMessage()], 409)
                : back()->withErrors(['counter' => $error->getMessage()]);
        }
        if (! $result['success']) {
            if ($request->wantsJson()) {
                return response()->json(['success' => false, 'message' => $result['message']], 422);
            }

            return back()->withErrors(['claim_code' => $result['message']]);
        }
        $payload = ['success' => true, 'message' => $result['message'], 'delivery' => $result['delivery']->only(['id', 'tracking_number', 'status'])];

        return $request->wantsJson() ? response()->json($payload) : back()->with('success', $result['message']);
    }

    public function pickupHours(Request $request): JsonResponse|RedirectResponse
    {
        $values = $request->validate(['hub_id' => ['required', new AsciiPositiveInteger, 'integer', 'min:1'],
            'operating_hours' => ['required', 'string', new ApplicationText('notes', 2, 255)]]);
        DB::transaction(function () use ($request, $values) {
            $hub = LogisticsHub::findOrFail($values['hub_id']);
            $this->eligibility->lockNetwork($hub->logistics_company_id, [$request->user()->id], [$hub->id]);
            abort_unless($this->eligibility->isCompanyManager($request->user(), $hub->logistics_company_id), 403);
            $hub->refresh()->update(['operating_hours' => trim($values['operating_hours'])]);
        });

        return $request->expectsJson() ? response()->json(['success' => true]) : back()->with('success', 'Actual pickup hours saved.');
    }

    /**
     * Dispatch parcel into designated barangay delivery bin.
     */
    public function sortBarangay(Request $request, LogisticsSortingInputService $inputs): JsonResponse|RedirectResponse
    {
        abort_unless($request->user()?->isLogistics(), 403, 'Only logistics operators may sort parcels.');

        $validated = $inputs->validate($request->all());

        $delivery = Delivery::with('order')->findOrFail($validated['delivery_id']);
        [$activeHub] = $this->getActiveHub($request, $request->user());

        if (
            ! $activeHub
            || $activeHub->logistics_company_id !== $delivery->logistics_company_id
            || $activeHub->id !== $delivery->destination_bayan_hub_id
        ) {
            return $this->operationError($request, 'This parcel is outside the active destination facility.', 403);
        }

        if ($delivery->delivery_type !== 'doorstep') {
            return $this->operationError($request, 'Self-pickup parcels must be staged at the counter, not assigned to a barangay bin.');
        }

        if ($delivery->status !== OrderStateMachineService::STATUS_ARRIVED_AT_DEST_HUB) {
            return $this->operationError($request, 'Parcel must be scanned into its destination Bayan Hub before sorting.');
        }

        if (! $delivery->destination_bayan_hub_id || $delivery->current_hub_id !== $delivery->destination_bayan_hub_id) {
            return $this->operationError($request, 'Parcel is not physically recorded at its destination Bayan Hub.');
        }

        $stateMachine = app(OrderStateMachineService::class);

        ['barangay' => $barangay, 'bin' => $bin] = $inputs->destination($delivery, $validated);

        $locationName = "Hub Sorting Bay ({$barangay} / {$bin})";

        try {
            $stateMachine->transition(
                delivery: $delivery,
                targetStatus: OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN,
                actor: $request->user(),
                scanMetadata: [
                    'hub_id' => $activeHub->id,
                    'destination_bin' => $bin,
                    'location_name' => $locationName,
                    'notes' => $validated['notes'] ?? "Sorted to bin {$bin} for {$barangay}",
                ]
            );
        } catch (DomainException $exception) {
            return $this->operationError($request, $exception->getMessage(), 409);
        }

        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'message' => "Parcel #{$delivery->tracking_number} sorted to {$bin}.",
                'delivery' => $delivery->fresh(),
            ]);
        }

        return back()->with('success', "Parcel #{$delivery->tracking_number} sorted to {$bin}.");
    }

    /**
     * Assign a sorted doorstep parcel to an eligible final-mile rider.
     */
    public function assignRider(Request $request, Delivery $delivery): JsonResponse|RedirectResponse
    {
        abort_unless($request->user()?->isLogistics(), 403, 'Only logistics operators may assign final-mile riders.');

        $validated = $request->validate([
            'rider_id' => 'required|exists:users,id',
            'notes' => 'nullable|string|max:500',
        ]);

        [$activeHub] = $this->getActiveHub($request, $request->user());
        if (
            ! $activeHub
            || $activeHub->logistics_company_id !== $delivery->logistics_company_id
            || $activeHub->id !== $delivery->destination_bayan_hub_id
        ) {
            return $this->operationError($request, 'This parcel is outside the active destination facility.', 403);
        }

        $rider = User::with('courierProfile')->findOrFail($validated['rider_id']);

        $result = DB::transaction(function () use ($delivery, $rider, $request, $validated) {
            $orderId = Delivery::whereKey($delivery->id)->value('order_id');
            $lockedOrder = Order::whereKey($orderId)->lockForUpdate()->firstOrFail();
            $lockedDelivery = Delivery::whereKey($delivery->id)->where('order_id', $lockedOrder->id)->lockForUpdate()->firstOrFail();

            if ($lockedDelivery->delivery_type !== 'doorstep') {
                return ['error' => 'Self-pickup parcels cannot be assigned to a delivery rider.'];
            }

            if (! in_array($lockedDelivery->status, [OrderStateMachineService::STATUS_SORTED_TO_BARANGAY_BIN, OrderStateMachineService::STATUS_ASSIGNED_TO_RIDER], true)) {
                return ['error' => 'Parcel must be sorted into its destination bin before rider assignment.'];
            }

            if ($lockedDelivery->assigned_rider_id && $lockedDelivery->assigned_rider_id !== $rider->id) {
                return ['error' => 'Parcel is already assigned to a final-mile rider.'];
            }

            try {
                $updated = app(OrderStateMachineService::class)->transition(
                    delivery: $lockedDelivery,
                    targetStatus: OrderStateMachineService::STATUS_ASSIGNED_TO_RIDER,
                    actor: $request->user(),
                    scanMetadata: [
                        'hub_id' => $lockedDelivery->destination_bayan_hub_id,
                        'rider_id' => $rider->id,
                        'location_name' => $lockedDelivery->destinationBayanHub?->name ?? 'Destination Bayan Hub',
                        'notes' => $validated['notes'] ?? "Assigned to final-mile rider {$rider->name}",
                    ]
                );
            } catch (DomainException $exception) {
                return ['error' => $exception->getMessage()];
            }

            return ['delivery' => $updated];
        });

        if (isset($result['error'])) {
            return $this->operationError($request, $result['error']);
        }

        $message = "Parcel #{$delivery->tracking_number} assigned to {$rider->name}.";
        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'message' => $message,
                'delivery' => $result['delivery']->fresh(),
            ]);
        }

        return back()->with('success', $message);
    }

    /**
     * Handle Mother Bag barcode scans directly on the Floor Scan Station.
     * In inspect mode: returns bag summary and member parcel count.
     * In confirm mode: in 1 DB transaction, opens bag, receives all member parcels into hub, and marks manifest/bag received.
     */
    protected function handleMotherBagScan(Request $request, string $barcode, LogisticsHub $hub, array $validated): JsonResponse|RedirectResponse
    {
        $bag = MotherBag::with(['source', 'destination'])->where('reference', $barcode)->first();
        if (! $bag) {
            return $this->operationError($request, 'This bag barcode was not found.', 404);
        }
        if ($bag->logistics_company_id !== $hub->logistics_company_id) {
            return $this->operationError($request, 'This bag is outside your logistics company.', 403);
        }
        if ($bag->destination_hub_id !== $hub->id) {
            return $this->operationError($request, 'This bag is expected at '.$bag->destination->name.'. No receipt was recorded.', 409);
        }
        if (($validated['mode'] ?? 'inspect') === 'confirm') {
            return $this->operationError($request, 'Open bag receiving to verify the actual seal, then scan each arriving parcel. Identifying a bag does not receive its contents.', 409);
        }
        $base = $request->is('hub/*', 'api/v1/logistics/*') ? '/hub' : '';

        return $this->scanResponse(['success' => true, 'confirmed' => false, 'is_master_bag' => true,
            'message' => 'Bag identified. Verify its seal in bag receiving, then receive individual parcels through their manifest.',
            'prompt' => ['action' => 'INSPECT_BAG', 'expected_status' => $bag->status, 'requires_confirmation' => false],
            'bag' => ['id' => $bag->id, 'reference' => $bag->reference, 'seal_number' => $bag->seal_number,
                'source_hub' => $bag->source->name, 'destination_hub' => $bag->destination->name,
                'parcel_count' => $bag->parcels()->whereNull('removed_at')->count(), 'status' => $bag->status,
                'receiving_url' => $base.'/mother-bags?hub_id='.$hub->id.'&bag='.$bag->id,
                'manifest_url' => $base.'/manifests?hub_id='.$hub->id]]);
    }

    /** Retain the old route with actionable feedback instead of inventing scans and seals. */
    public function fastDispatch(Request $request): JsonResponse|RedirectResponse
    {
        abort_unless($request->user()?->isLogistics(), 403, 'Only logistics operators may dispatch parcels.');
        [$hub] = $this->getActiveHub($request, $request->user());
        abort_unless($hub && $this->eligibility->canScan($request->user(), $hub), 403, 'An active handler assignment is required.');
        $base = $request->is('hub/*') ? '/hub' : '';

        return $this->operationError($request, 'Prepare the actual bag and manifest, verify its seal and scan its load before dispatch. No custody was changed.', 409,
            ['manifest_url' => $base.'/manifests?hub_id='.$hub->id]);
    }

    /**
     * Printable barcode command sheet for floor workstations.
     */
    public function commandSheet(Request $request)
    {
        abort_unless($request->user()?->isLogistics() || $request->user()?->isAdmin(), 403, 'Only logistics handlers may access the command sheet.');

        $commands = [
            [
                'code' => 'CMD-DISPATCH',
                'label' => 'Fast Outbound Dispatch',
                'description' => 'Trigger immediate line-haul/feeder bag manifest seal & dispatch',
            ],
            [
                'code' => 'CMD-CONFIRM',
                'label' => 'Confirm Intake',
                'description' => 'Acknowledge inspection and confirm custody transfer',
            ],
            [
                'code' => 'CMD-CLEAR',
                'label' => 'Clear Buffer',
                'description' => 'Reset the active workstation scan input buffer',
            ],
        ];

        $bins = [];
        for ($i = 1; $i <= 12; $i++) {
            $code = sprintf('LOC-BIN-%02d', $i);
            $bins[] = [
                'code' => $code,
                'label' => sprintf('Sorting Bin %02d', $i),
                'description' => sprintf('Standard floor sorting lane / staging bin #%d', $i),
            ];
        }

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'commands' => $commands,
                'bins' => $bins,
            ]);
        }

        if ($request->query('format') === 'blade') {
            return view('hub.command-sheet', compact('commands', 'bins'));
        }

        [$activeHub] = app(LogisticsEligibilityService::class)->hubContext($request);
        $canScan = $request->user()?->isLogistics()
            ? app(LogisticsEligibilityService::class)->canScan($request->user(), $activeHub)
            : false;

        return Inertia::render('Hub/CommandSheet', [
            'commands' => $commands,
            'bins' => $bins,
            'canScan' => $canScan,
            'hubId' => $activeHub?->id,
        ]);
    }

    private function operationError(Request $request, string $message, int $status = 422, array $details = []): JsonResponse|RedirectResponse
    {
        if ($request->wantsJson()) {
            return response()->json(['success' => false, 'error' => $message, ...$details], $status);
        }

        return back()->with('error', $message);
    }
}
