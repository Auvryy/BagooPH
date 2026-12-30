<?php

namespace App\Services\Logistics;

use App\Models\Delivery;
use App\Models\DeliveryCheckpoint;
use App\Models\HandoverIssue;
use App\Models\LogisticsHub;
use App\Models\LogisticsManifestEvent;
use App\Models\MotherBagParcel;
use App\Models\ParcelRecoveryCase;
use App\Models\PickupClaimEvent;
use App\Models\ShipmentFinancialPlan;
use App\Models\User;
use App\Rules\PhilippineContact;
use App\Services\Finance\ShipmentLossCustody;
use App\Services\Orders\OrderTrackingService;
use DomainException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Schema;

class HubParcelWorkstationService
{
    private const TERMINAL = ['delivered', 'customer_collected', 'completed', 'cancelled', 'returned'];

    private const STAGES = [
        'unassigned' => 'Awaiting seller preparation', 'assigned_pickup' => 'Pickup rider assigned',
        'picked_up' => 'Awaiting origin Bayan Hub intake', 'arrived_at_origin_hub' => 'Received at origin Bayan Hub',
        'in_transit_to_mother_hub' => 'On manifest to Mother Hub', 'arrived_at_mother_hub' => 'Received at Mother Hub',
        'sorted_to_line_haul' => 'Sorted for next hub transfer', 'in_transit_to_destination_hub' => 'On manifest to destination Bayan Hub',
        'arrived_at_destination_hub' => 'Received at destination Bayan Hub', 'sorted_to_barangay_bin' => 'Sorted to destination barangay bin',
        'assigned_to_rider' => 'Final-mile rider assigned; awaiting departure', 'out_for_delivery' => 'Out for delivery',
        'ready_for_hub_pickup' => 'Staged for secure counter collection', 'customer_collected' => 'Buyer collected at counter',
        'delivered' => 'Delivered to buyer', 'completed' => 'Buyer receipt confirmed', 'cancelled' => 'Cancelled',
        'delivery_failed' => 'Delivery failed', 'return_to_sender' => 'Return to seller in progress',
        'return_in_transit' => 'On return manifest', 'returned' => 'Returned to seller',
        'parcel_recovery_held' => 'Held for parcel recovery', 'parcel_recovery_in_transit' => 'On recovery manifest',
    ];

    public function __construct(
        private readonly LogisticsEligibilityService $eligibility,
        private readonly LogisticsRoutingEngine $routing,
        private readonly PickupClaimService $pickup,
    ) {}

    public function counterQueue(?LogisticsHub $hub, string $search = ''): Builder
    {
        $query = Delivery::query()->with(['order.buyer', 'order.items.product', 'currentHub', 'courier', 'assignedRider',
            'latestCustodyCheckpoint', 'latestOriginalCheckpoint', 'pickupClaim'])
            ->where('delivery_type', 'hub_self_pickup')
            ->where('destination_bayan_hub_id', $hub?->id ?? 0)
            ->where('logistics_company_id', $hub?->logistics_company_id ?? 0)
            ->where('current_hub_id', $hub?->id ?? 0)
            ->whereIn('status', ['arrived_at_destination_hub', 'ready_for_hub_pickup', 'sorted_to_barangay_bin']);

        if ($search !== '') {
            $mobile = PhilippineContact::canonical($search);
            $query->where(fn ($match) => $match->where('tracking_number', 'like', "%{$search}%")
                ->orWhereHas('order', fn ($order) => $order->where('order_number', 'like', "%{$search}%"))
                ->orWhereHas('order.buyer', fn ($buyer) => $buyer->where(fn ($contact) => $contact
                    ->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%")
                    ->when($mobile !== null, fn ($buyer) => $buyer->orWhere('phone', $mobile)))));
        }

        return $query;
    }

    public function counterParcel(Delivery $parcel, LogisticsHub $hub, User $actor, string $base): array
    {
        return [
            'id' => $parcel->id,
            'tracking_number' => $parcel->tracking_number,
            'order_number' => $parcel->order?->order_number ?? 'N/A',
            'buyer_name' => $parcel->order?->buyer?->name ?? 'Customer',
            'buyer_phone' => $parcel->order?->buyer?->phone ?? 'N/A',
            'status' => $parcel->status,
            'destination_bin' => $this->recordedBin($parcel),
            'total_amount' => (float) ($parcel->order?->total_amount ?? 0),
            'payment_method' => $parcel->order?->payment_method ?? 'cod',
            'item_count' => $parcel->order?->items?->count() ?? 0,
            'items' => $parcel->order?->items?->map(fn ($item) => [
                'name' => $item->product?->name ?? 'Item', 'quantity' => $item->quantity, 'price' => (float) $item->price,
            ]) ?? [],
            'arrived_at' => $parcel->pickupClaim?->ready_at->timezone('Asia/Manila')->format('M d, H:i'),
            'buyer_id' => $parcel->order->buyer_id,
            'claim' => $parcel->pickupClaim?->only(['reference', 'status', 'expires_at', 'locked_until']),
            'guidance' => $this->guidance($parcel, $hub, $actor, collect(), $base),
        ];
    }

    public function stagedCounterCount(LogisticsHub $hub): int
    {
        return $this->counterQueue($hub)->where('status', 'ready_for_hub_pickup')
            ->whereHas('latestCustodyCheckpoint', fn ($checkpoint) => $checkpoint->where('checkpoint_type', 'ready_for_hub_pickup')
                ->where('hub_id', $hub->id)->whereNotNull('scanned_by_id')
                ->whereColumn('delivery_checkpoints.barcode_scanned', 'deliveries.tracking_number')
                ->where('custody_after->kind', 'hub')->where('custody_after->hub_id', $hub->id))->count();
    }

    public function recordedBin(?Delivery $parcel): ?string
    {
        $bin = $parcel?->destination_bin;
        // Older routes wrote this placeholder before any physical staging.
        if (! trim((string) $bin) || ($parcel->delivery_type === 'hub_self_pickup' && $bin === 'STAGE: SELF-PICKUP-SHELF')) {
            return null;
        }

        return $bin;
    }

    public function registry(?LogisticsHub $hub): Builder
    {
        if (! $hub) {
            return Delivery::query()->whereKey(0);
        }

        return Delivery::query()->where('logistics_company_id', $hub->logistics_company_id)->where(function ($query) use ($hub) {
            $query->where('current_hub_id', $hub->id)
                ->orWhere(fn ($intake) => $intake->where('origin_bayan_hub_id', $hub->id)->whereNull('current_hub_id')->where('status', 'picked_up'))
                ->orWhere(fn ($failed) => $failed->where('destination_bayan_hub_id', $hub->id)->whereNull('current_hub_id')->whereRaw("deliveries.status = 'delivery_failed'"));
        });
    }

    public function filter(Builder $query, string $status, ?LogisticsHub $hub): Builder
    {
        return match ($status) {
            'all' => $query,
            'in_hub' => $query->where('current_hub_id', $hub?->id ?? 0)->whereNotIn('status', self::TERMINAL)
                ->whereHas('latestCustodyCheckpoint', fn ($checkpoint) => $checkpoint->where('custody_after->kind', 'hub')->where('custody_after->hub_id', $hub?->id ?? 0)),
            'ready_pickup' => $query->where('delivery_type', 'hub_self_pickup')->where('destination_bayan_hub_id', $hub?->id ?? 0)
                ->whereIn('status', ['arrived_at_destination_hub', 'ready_for_hub_pickup']),
            default => $query->whereRaw('deliveries.status = ?', [$status]),
        };
    }

    public function counts(?LogisticsHub $hub): array
    {
        $start = now('Asia/Manila')->startOfDay()->utc();
        $handoverCount = DeliveryCheckpoint::query()->where('hub_id', $hub?->id ?? 0)->whereNull('source_checkpoint_id')
            ->whereNotNull('scanned_by_id')->where('created_at', '>=', $start)->where('created_at', '<', $start->copy()->addDay())
            ->whereIn('checkpoint_type', ['in_transit_to_mother_hub', 'in_transit_to_destination_hub', 'return_in_transit',
                'parcel_recovery_departed', 'out_for_delivery', 'customer_collected'])
            ->whereIn('custody_after->kind', ['manifest', 'courier', 'buyer'])
            ->whereHas('delivery', fn ($parcel) => $parcel->where('logistics_company_id', $hub?->logistics_company_id ?? 0)
                ->whereColumn('deliveries.tracking_number', 'delivery_checkpoints.barcode_scanned'))
            ->distinct()->count('delivery_id');

        return [
            'all' => $this->registry($hub)->count(),
            'in_hub' => $this->filter($this->registry($hub), 'in_hub', $hub)->count(),
            'out_for_delivery' => $this->filter($this->registry($hub), 'out_for_delivery', $hub)->count(),
            'ready_pickup' => $this->filter($this->registry($hub), 'ready_pickup', $hub)->count(),
            'handovers_today' => $handoverCount,
        ];
    }

    /**
     * Batch-preload shared per-page workstation state to prevent N+1 queries on queue tables.
     *
     * @return array<string, mixed>
     */
    public function preloadGuidanceContext(Collection $parcels, ?LogisticsHub $hub, User $actor): array
    {
        if (! $hub || $parcels->isEmpty()) {
            return [];
        }

        $deliveryIds = $parcels->pluck('id')->filter()->values();
        $companyIds = $parcels->pluck('logistics_company_id')->filter()->unique()->values();

        $canScan = $actor->isLogistics() && $this->eligibility->canScan($actor, $hub);
        $managerByCompany = [];
        if ($actor->isLogistics()) {
            foreach ($companyIds as $companyId) {
                $managerByCompany[$companyId] = $this->eligibility->isCompanyManager($actor, $companyId);
            }
        }

        $lossPlanDeliveryIds = Schema::hasTable('shipment_financial_plans')
            ? ShipmentFinancialPlan::query()
                ->where('kind', 'transit_loss')
                ->whereIn('delivery_id', $deliveryIds)
                ->whereNull('buyer_return_case_id')
                ->pluck('delivery_id', 'delivery_id')
                ->all()
            : [];

        $handoverHolds = Schema::hasTable('handover_issues')
            ? HandoverIssue::query()
                ->whereIn('active_delivery_id', $deliveryIds)
                ->where('state', 'needs_recovery')
                ->get()
                ->keyBy('active_delivery_id')
            : collect();

        $outgoingByDelivery = [];
        $outgoing = app(LogisticsManifestService::class)->readable($actor)
            ->where('source_hub_id', $hub->id)
            ->whereIn('status', ['draft', 'sealed'])
            ->whereHas('parcels', fn ($members) => $members->whereIn('delivery_id', $deliveryIds)->where('included', true))
            ->with(['parcels' => fn ($members) => $members->whereIn('delivery_id', $deliveryIds)->where('included', true)])
            ->latest('id')
            ->get();

        foreach ($outgoing as $manifest) {
            foreach ($manifest->parcels as $member) {
                $outgoingByDelivery[$member->delivery_id] ??= $manifest;
            }
        }

        $manifestIds = $parcels
            ->filter(fn ($parcel) => ($parcel->latestCustodyCheckpoint?->custody_after['kind'] ?? null) === 'manifest')
            ->map(fn ($parcel) => $parcel->latestCustodyCheckpoint?->custody_after['manifest_id'] ?? null)
            ->filter()
            ->unique()
            ->values();

        $incomingByKey = [];
        if ($manifestIds->isNotEmpty()) {
            $incoming = app(LogisticsManifestService::class)->readable($actor)
                ->whereIn('id', $manifestIds)
                ->where('destination_hub_id', $hub->id)
                ->where('status', 'dispatched')
                ->with(['parcels' => fn ($members) => $members->whereIn('delivery_id', $deliveryIds)->where('included', true)->whereNull('received_at')])
                ->get();

            foreach ($incoming as $manifest) {
                foreach ($manifest->parcels as $member) {
                    $incomingByKey[$manifest->id.':'.$member->delivery_id] = $manifest;
                }
            }
        }

        $receiptRefs = $parcels
            ->map(fn ($parcel) => $parcel->latestCustodyCheckpoint?->custody_after['manifest_scan_reference'] ?? null)
            ->filter()
            ->unique()
            ->values();

        $receiptsByRef = collect();
        if ($receiptRefs->isNotEmpty()) {
            $receiptsByRef = LogisticsManifestEvent::with(['manifest', 'parcel'])
                ->whereIn('reference', $receiptRefs)
                ->where('event_type', 'parcel_received')
                ->where('hub_id', $hub->id)
                ->whereHas('parcel', fn ($member) => $member->whereIn('delivery_id', $deliveryIds))
                ->get()
                ->groupBy('reference');
        }

        $recoveryDeliveryIds = Schema::hasTable('parcel_recovery_cases')
            ? ParcelRecoveryCase::query()
                ->whereIn('active_delivery_id', $deliveryIds)
                ->pluck('active_delivery_id', 'active_delivery_id')
                ->all()
            : [];

        $eligibleHubIds = LogisticsHub::eligible()
            ->where('logistics_company_id', $hub->logistics_company_id)
            ->pluck('id', 'id')
            ->all();

        return [
            'can_scan' => $canScan,
            'manager_by_company' => $managerByCompany,
            'loss_plan_delivery_ids' => $lossPlanDeliveryIds,
            'handover_holds' => $handoverHolds,
            'outgoing_by_delivery' => $outgoingByDelivery,
            'incoming_by_key' => $incomingByKey,
            'receipts_by_ref' => $receiptsByRef,
            'recovery_delivery_ids' => $recoveryDeliveryIds,
            'eligible_hub_ids' => $eligibleHubIds,
        ];
    }

    public function guidance(Delivery $parcel, LogisticsHub $hub, User $actor, Collection $riders, string $base, ?array $preloaded = null): array
    {
        $custody = $parcel->latestCustodyCheckpoint?->custody_after ?? ['kind' => 'unknown'];
        $atHub = ($custody['kind'] ?? null) === 'hub' && ($custody['hub_id'] ?? null) === $hub->id && $parcel->current_hub_id === $hub->id;
        $handler = $preloaded !== null && array_key_exists('can_scan', $preloaded)
            ? (bool) $preloaded['can_scan']
            : ($actor->isLogistics() && $this->eligibility->canScan($actor, $hub));
        $manager = $preloaded !== null && array_key_exists($parcel->logistics_company_id, $preloaded['manager_by_company'] ?? [])
            ? (bool) $preloaded['manager_by_company'][$parcel->logistics_company_id]
            : ($actor->isLogistics() && $this->eligibility->isCompanyManager($actor, $parcel->logistics_company_id));
        $guide = [
            'stage' => self::STAGES[$parcel->status] ?? 'Unrecognized parcel stage',
            'order_status' => OrderTrackingService::label($parcel->order, $parcel),
            'custodian' => $this->custodian($parcel, $custody),
            'custody_recorded_at' => $parcel->latestCustodyCheckpoint?->created_at->toIso8601String(),
            'next_step' => 'Review the parcel records', 'responsible' => 'Mother Hub manager',
            'blocker' => null, 'action' => 'wait', 'can_act' => false, 'href' => null,
            'eligible_rider_ids' => [], 'ready_for_collection' => false,
        ];
        $next = fn (string $step, string $responsible, string $action = 'wait', bool $canAct = false, ?string $path = null, ?string $blocker = null): array => [...$guide, 'next_step' => $step, 'responsible' => $responsible, 'action' => $action, 'can_act' => $canAct,
            'href' => $canAct && $path ? $base.$path.'?hub_id='.$hub->id : null, 'blocker' => $blocker];

        $hasLossPlanCheck = $preloaded !== null && array_key_exists('loss_plan_delivery_ids', $preloaded);
        $loss = (! $hasLossPlanCheck || isset($preloaded['loss_plan_delivery_ids'][$parcel->id]))
            ? app(ShipmentLossCustody::class)->authority($parcel)
            : null;
        if ($loss) {
            $salvaged = app(ShipmentLossCustody::class)->releasedReconciliation($parcel)?->outcome_path === 'already_settled_salvage';
            $found = ($custody['kind'] ?? null) === 'loss_quarantine';
            if ($salvaged) {
                return [...$guide, 'stage' => 'Salvaged parcel custody',
                    'next_step' => 'Hold the salvaged parcel under closed salvage custody',
                    'responsible' => 'Holding logistics facility', 'blocker' => ShipmentLossCustody::SALVAGE_HOLD,
                    'action' => 'recovery', 'can_act' => $handler, 'href' => $handler ? '/loss-found/'.$loss->id.'?hub_id='.$hub->id : null];
            }

            return [...$guide, 'stage' => $found ? 'Found parcel in quarantine' : 'Reviewed transit loss',
                'next_step' => $found ? 'Keep the parcel on hold for independent reconciliation' : 'Record actual found-parcel intake if the parcel is present',
                'responsible' => 'Assigned hub handler and independent reviewer', 'blocker' => 'Ordinary movement is paused during the original loss review.',
                'action' => 'recovery', 'can_act' => $handler, 'href' => $handler ? '/loss-found/'.$loss->id.'?hub_id='.$hub->id : null];
        }

        $held = $preloaded !== null && array_key_exists('handover_holds', $preloaded)
            ? $preloaded['handover_holds']->get($parcel->id)
            : app(HandoverHoldService::class)->active($parcel);
        if ($held) {
            $readable = app(HandoverIssueService::class)->readable($actor)->whereKey($held->id)->exists();

            return [...$guide, 'next_step' => 'Continue supervised handover recovery', 'responsible' => 'Independent reviewer, named holder and receiving hub handler',
                'blocker' => 'Ordinary parcel actions are paused until the actual recovery receipt.', 'action' => 'recovery',
                'can_act' => $readable, 'href' => $readable ? '/handover-issues/'.$held->id : null];
        }
        if (($custody['kind'] ?? 'unknown') === 'unknown') {
            return $next('Review missing custody evidence', 'Mother Hub manager', blocker: 'No retained custody checkpoint establishes the parcel holder. A status or assignment cannot replace a handover.');
        }
        $lossSellerReturn = in_array($parcel->status, ['return_to_sender', 'return_in_transit', 'returned'], true)
            && app(DeliveryReturnService::class)->activeSellerReturnReconciliation($parcel) !== null;
        $expectedOrder = match ($parcel->status) {
            'picked_up' => ['picked_up'],
            'arrived_at_origin_hub', 'arrived_at_mother_hub', 'sorted_to_line_haul', 'in_transit_to_mother_hub', 'in_transit_to_destination_hub', 'arrived_at_destination_hub' => ['at_sorting_center'],
            'sorted_to_barangay_bin', 'ready_for_hub_pickup' => ['sorted'],
            'assigned_to_rider' => ['assigned_to_rider'], 'out_for_delivery' => ['out_for_delivery'],
            'delivery_failed' => ['delivery_failed'],
            'return_to_sender', 'return_in_transit' => $lossSellerReturn ? ['cancelled'] : ['delivery_failed'],
            'delivered', 'customer_collected' => ['delivered', 'completed'],
            'returned' => $lossSellerReturn ? ['cancelled', 'returned'] : ['returned'],
            default => null,
        };
        if ($expectedOrder && ! in_array($parcel->order?->status, $expectedOrder, true)) {
            return $next('Review the order and parcel stages', 'Mother Hub manager', blocker: 'The recorded commercial order state does not match this parcel stage. Refresh or review its source records before continuing.');
        }
        if (in_array($parcel->status, self::TERMINAL, true)
            || (in_array($parcel->order?->status, ['cancelled', 'completed', 'returned'], true) && ! ($lossSellerReturn && $parcel->status !== 'returned'))) {
            $awaitBuyer = $parcel->order?->status === 'delivered' && ($custody['kind'] ?? null) === 'buyer'
                && ($custody['user_id'] ?? null) === $parcel->order->buyer_id;

            return $next($awaitBuyer ? 'Await buyer receipt confirmation' : 'Retain the recorded outcome', $awaitBuyer ? 'Owning buyer' : 'Mother Hub manager', blocker: 'No further hub custody action is available.');
        }
        if (in_array($parcel->status, ['parcel_recovery_held', 'parcel_recovery_in_transit'], true)) {
            $readable = app(ParcelRecoveryService::class)->observations($actor)->whereHas('recoveryCase', fn ($case) => $case->where('delivery_id', $parcel->id))->exists();

            return $next('Continue the recorded parcel recovery', 'Mother Hub manager and assigned recovery handlers', 'recovery', $readable, '/parcel-recovery', $readable ? null : 'This account has no access to the recovery observation.');
        }
        if (in_array($parcel->status, ['unassigned', 'assigned', 'assigned_pickup'], true) && ($custody['kind'] ?? null) === 'seller') {
            return $next('Pickup rider must confirm collection', 'Assigned pickup rider',
                blocker: 'The pickup rider must confirm collection from the seller before a hub can receive this parcel.');
        }
        if ($parcel->status === 'picked_up' || ($parcel->status === 'delivery_failed' && $parcel->current_hub_id === null)) {
            $expectedRider = $parcel->status === 'picked_up' ? $parcel->courier_id : $parcel->assigned_rider_id;
            $expectedHub = $parcel->status === 'picked_up' ? $parcel->origin_bayan_hub_id : $parcel->destination_bayan_hub_id;
            if (($custody['kind'] ?? null) !== 'courier' || ($custody['user_id'] ?? null) !== $expectedRider
                || $hub->id !== $expectedHub || $parcel->current_hub_id !== null) {
                return $next('Review the expected rider handover', 'Mother Hub manager', blocker: 'Recorded custody does not match the expected rider.');
            }

            return $next('Receive the physical parcel from its rider', 'Assigned receiving handler', 'scan', $handler, '/scan', $handler ? null : 'An assigned handler must record the intake scan.');
        }
        if (($custody['kind'] ?? null) === 'manifest') {
            $incoming = $preloaded !== null && array_key_exists('incoming_by_key', $preloaded)
                ? ($preloaded['incoming_by_key'][($custody['manifest_id'] ?? 0).':'.$parcel->id] ?? null)
                : app(LogisticsManifestService::class)->readable($actor)
                    ->whereKey($custody['manifest_id'] ?? 0)->where('logistics_company_id', $parcel->logistics_company_id)
                    ->where('destination_hub_id', $hub->id)->where('status', 'dispatched')
                    ->whereHas('parcels', fn ($members) => $members->where('delivery_id', $parcel->id)->where('included', true)->whereNull('received_at'))
                    ->first();
            if ($incoming) {
                // A parcel inside a Mother Bag is received only after the bag's seal is verified and the bag opened.
                if (MotherBagParcel::where('active_delivery_id', $parcel->id)->whereHas('bag', fn ($bag) => $bag->where('manifest_id', $incoming->id)->whereNull('opened_at'))->exists()) {
                    return $next('Scan its Mother Bag tag and verify the seal first', 'Assigned receiving handler', 'bag', $handler,
                        '/mother-bags?hub_id='.$hub->id, $handler ? null : 'An assigned receiving handler must open the arriving bag.');
                }

                // One scan records the manifest receipt (see LogisticsHubWorkstationController::receiveOnArrivingManifest).
                return $next('Scan to receive the parcel from its incoming manifest', 'Assigned receiving handler', 'scan', $handler,
                    '/scan', $handler ? null : 'An assigned receiving handler must record the manifest receipt.');
            }
        }
        if ($atHub) {
            $outgoing = $preloaded !== null && array_key_exists('outgoing_by_delivery', $preloaded)
                ? ($preloaded['outgoing_by_delivery'][$parcel->id] ?? null)
                : app(LogisticsManifestService::class)->readable($actor)
                    ->where('source_hub_id', $hub->id)->whereIn('status', ['draft', 'sealed'])
                    ->whereHas('parcels', fn ($members) => $members->where('delivery_id', $parcel->id)->where('included', true))
                    ->latest('id')->first();
            if ($outgoing) {
                return $next($outgoing->status === 'draft' ? 'Finish loading and seal the existing manifest' : 'Record departure on the sealed manifest',
                    'Assigned source-hub handler', 'manifest', $handler, '/manifests/'.$outgoing->id,
                    $handler ? null : 'The assigned source-hub handler must continue this original manifest.');
            }
        }
        if (! $atHub) {
            return $next('Review custody before another hub action', 'Mother Hub manager', blocker: 'The selected facility is not the recorded parcel holder.');
        }
        if ($custody['manifest_scan_reference'] ?? null) {
            $receipt = $preloaded !== null && array_key_exists('receipts_by_ref', $preloaded)
                ? collect($preloaded['receipts_by_ref']->get($custody['manifest_scan_reference'], []))->first(
                    fn ($event) => $event->parcel?->delivery_id === $parcel->id
                        && $event->manifest?->logistics_company_id === $parcel->logistics_company_id
                )
                : LogisticsManifestEvent::with('manifest')->where('reference', $custody['manifest_scan_reference'])
                    ->where('event_type', 'parcel_received')->where('hub_id', $hub->id)
                    ->whereHas('parcel', fn ($member) => $member->where('delivery_id', $parcel->id))
                    ->whereHas('manifest', fn ($manifest) => $manifest->where('logistics_company_id', $parcel->logistics_company_id))->first();
            if ($receipt && $receipt->manifest->status !== 'closed') {
                return $next('Finish the incoming manifest receipt and closure', 'Assigned receiving handler records receipts and closes',
                    'manifest', $handler, '/manifests/'.$receipt->manifest_id,
                    'The incoming manifest is '.$receipt->manifest->status.'. Complete its receiving checks before the next handover.');
            }
        }
        if ($parcel->status === 'assigned_to_rider') {
            $profile = $parcel->assignedRider?->courierProfile;
            if (! $this->eligibility->isOperational($profile) || $profile->assigned_hub_id !== $hub->id || $profile->logistics_company_id !== $parcel->logistics_company_id) {
                return $next('Review the assigned rider\'s eligibility', 'Mother Hub manager', blocker: 'The assigned rider is unavailable for this facility. Preserve the assignment and hub custody until authorized recovery is recorded.');
            }

            return $next('Await the assigned rider\'s departure scan', $parcel->assignedRider?->name ?? 'Assigned final-mile rider', blocker: 'Rider assignment leaves custody at the hub until that rider scans departure.');
        }
        if ($parcel->status === 'sorted_to_barangay_bin') {
            if ($parcel->delivery_type !== 'doorstep' || $parcel->order?->status !== 'sorted' || $hub->id !== $parcel->destination_bayan_hub_id) {
                return $next('Review the recorded sorting state', 'Mother Hub manager', blocker: 'Rider assignment requires a sorted doorstep parcel at its destination Bayan Hub.');
            }
            $ids = $riders->filter(fn ($rider) => ! $rider['assigned_barangay'] || strcasecmp(trim($rider['assigned_barangay']), trim((string) $parcel->order?->destination_barangay)) === 0)->pluck('id')->values()->all();

            return [...$next('Assign an eligible final-mile rider', 'Mother Hub manager or assigned handler', 'assign', $handler && $ids !== [], '/deliveries',
                blocker: ! $handler ? 'This account may read the parcel but cannot assign its rider.' : ($ids === [] ? 'No available eligible rider serves this facility and barangay.' : null)), 'eligible_rider_ids' => $ids];
        }
        if ($parcel->status === 'ready_for_hub_pickup') {
            $claim = $parcel->pickupClaim;
            if ($claim?->status === 'expired' && PickupClaimEvent::where('pickup_claim_id', $claim->id)->where('event_type', 'holding_expired')->exists()) {
                return $next('Scan to start the recorded expired-pickup return', 'Assigned counter handler', 'scan', $handler, '/scan', $handler ? null : 'An assigned handler must scan the expired parcel.');
            }
            $blocker = $this->pickup->collectionBlocker($parcel, $hub);
            if ($blocker) {
                return $next('Review counter collection readiness', 'Assigned counter handler', blocker: $blocker);
            }

            return [...$next('Verify buyer identity, claim code and exact COD before release', 'Assigned counter handler', 'counter', $handler, '/counter', $handler ? null : 'An assigned counter handler must verify and release the parcel.'), 'ready_for_collection' => true];
        }

        $canFastOriginDispatch = $preloaded !== null
            && ! isset($preloaded['loss_plan_delivery_ids'][$parcel->id])
            && ! isset($preloaded['recovery_delivery_ids'][$parcel->id])
            && $parcel->status === 'arrived_at_origin_hub'
            && $parcel->current_hub_id === $hub->id
            && $hub->id === $parcel->origin_bayan_hub_id
            && $parcel->order?->logistics_flow_version >= 2
            && $parcel->origin_mother_hub_id
            && isset($preloaded['eligible_hub_ids'][$parcel->origin_mother_hub_id])
            && isset($preloaded['eligible_hub_ids'][$hub->id])
            && $parcel->originMotherHub?->tier === 'regional_mother_hub'
            && is_array($parcel->route_hub_ids)
            && ($parcel->route_hub_ids[0] ?? null) === $hub->id
            && ($parcel->route_hub_ids[1] ?? null) === $parcel->origin_mother_hub_id;

        if ($canFastOriginDispatch) {
            return $next('Prepare the next manifest and record its load and dispatch scans', 'Assigned source-hub handler prepares, loads and dispatches', 'manifest', $handler, '/manifests', $handler ? null : 'An assigned source-hub handler must continue the transfer.');
        }

        $prompt = $this->routing->getDynamicScanPrompt($parcel, $hub);
        if ($prompt['action'] === 'AWAIT_BARANGAY_SORT') {
            return $next('Sort to the recorded destination barangay bin', 'Assigned destination handler', 'sort', $handler, '/deliveries', blocker: $handler ? null : 'An assigned handler must record sorting.');
        }
        if ($prompt['action'] === 'STAGE_FOR_PICKUP') {
            $blocker = ! $hub->allows_self_pickup ? 'Counter pickup is disabled at this facility.'
                : (! trim((string) $hub->operating_hours) ? 'The Mother Hub manager must record actual pickup hours before staging.' : null);

            return $next('Scan to stage the parcel for secure pickup', 'Assigned counter handler', 'scan', $handler && ! $blocker, '/scan', $blocker ?? ($handler ? null : 'An assigned handler must scan pickup staging.'));
        }
        if (in_array($prompt['action'], ['DISPATCH_TO_FEEDER', 'DISPATCH_LINE_HAUL', 'DISPATCH_RETURN_MANIFEST'], true)) {
            try {
                app(LogisticsManifestService::class)->nextHub($parcel);
            } catch (DomainException $error) {
                return $next('Review manifest readiness', 'Assigned source-hub handler', blocker: $error->getMessage());
            }

            return $next('Prepare the next manifest and record its load and dispatch scans', 'Assigned source-hub handler prepares, loads and dispatches', 'manifest', $handler, '/manifests', $handler ? null : 'An assigned source-hub handler must continue the transfer.');
        }
        if ($prompt['action'] === 'AWAIT_RETRY_REVIEW') {
            $canApprove = $manager || ($handler && $hub->id === $parcel->destination_bayan_hub_id && ($parcel->latestAttempt?->attempt_number ?? 1) < 2);

            return $next('Review the failed attempt and approved retry date', $canApprove ? 'Destination Bayan Hub operator or Mother Hub manager' : 'Mother Hub manager', 'review', $canApprove, '/delivery-recovery', 'A retry requires approval and the approved date before a handler releases it.');
        }
        if ($prompt['action'] === 'AWAIT_SELLER_RECEIPT') {
            return $next('Await the owning seller\'s return receipt scan', 'Owning seller', blocker: 'Hub staging does not mark the order Returned.');
        }
        if (in_array($prompt['action'], ['SORT_TO_LINE_HAUL', 'RELEASE_APPROVED_RETRY', 'STAGE_SELLER_RETURN'], true)) {
            if ($prompt['action'] === 'SORT_TO_LINE_HAUL' && ! in_array($hub->id, [$parcel->origin_mother_hub_id, $parcel->destination_mother_hub_id], true)) {
                return $next('Review the recorded Mother Hub route', 'Mother Hub manager', blocker: 'This facility is not a Mother Hub on the original parcel route.');
            }

            $label = match ($prompt['action']) {
                'SORT_TO_LINE_HAUL' => 'Scan Mother Hub sorting for the next transfer',
                'RELEASE_APPROVED_RETRY' => 'Scan to release the approved retry for sorting',
                default => 'Scan seller-return staging',
            };

            return $next($label, 'Assigned facility handler', 'scan', $handler, '/scan', $handler ? null : 'An assigned handler must record this scan.');
        }

        return $next('Review the parcel\'s supported recovery records', 'Mother Hub manager', blocker: $prompt['action'] === 'AWAIT_RETURN_REVIEW' ? $prompt['prompt'] : 'No supported next hub action is established for this state.');
    }

    private function custodian(Delivery $parcel, array $custody): string
    {
        return match ($custody['kind'] ?? 'unknown') {
            'loss_quarantine' => $parcel->currentHub && $parcel->currentHub->id === ($custody['hub_id'] ?? null)
                ? 'Quarantine: '.$parcel->currentHub->name : 'Recorded quarantine holder; facility state needs review',
            'hub' => $parcel->currentHub && $parcel->currentHub->id === ($custody['hub_id'] ?? null)
                ? $parcel->currentHub->name : 'Recorded hub; facility state needs review',
            'courier' => ($custody['user_id'] ?? null) === $parcel->courier_id
                ? 'Pickup rider: '.($parcel->courier?->name ?? 'Recorded pickup rider')
                : (($custody['user_id'] ?? null) === $parcel->assigned_rider_id ? 'Delivery rider: '.($parcel->assignedRider?->name ?? 'Recorded delivery rider') : 'Recorded courier; assignment needs review'),
            'manifest' => 'Transport manifest: '.($custody['manifest_reference'] ?? 'Recorded manifest'),
            'buyer' => 'Buyer (handover recorded)',
            'seller' => in_array($parcel->status, ['unassigned', 'assigned', 'assigned_pickup'], true) ? 'Seller (awaiting pickup)' : 'Seller (return receipt recorded)',
            default => 'Custody not established',
        };
    }
}
