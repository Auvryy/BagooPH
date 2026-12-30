<?php

namespace App\Http\Controllers\Logistics;

use App\Http\Controllers\Controller;
use App\Models\LogisticsHub;
use App\Models\LogisticsManifest;
use App\Models\MotherBag;
use App\Services\Logistics\CargoHandlingService;
use App\Services\Logistics\HandoverHoldService;
use App\Services\Logistics\LogisticsEligibilityService;
use App\Services\Logistics\LogisticsManifestService;
use App\Services\Logistics\MotherBagService;
use DomainException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;

class MotherBagController extends Controller
{
    public function index(Request $request, MotherBagService $service, LogisticsEligibilityService $eligibility)
    {
        $actor = $request->user();
        abort_unless($actor->isLogistics(), 403);
        $stations = $eligibility->accessibleHubs($actor)->get();
        // A receiving facility is a route choice, not permission to work at that facility.
        $hubs = LogisticsHub::eligible()->whereIn('logistics_company_id', $stations->pluck('logistics_company_id'))->get();
        $query = $service->readable($actor)->with(['source', 'destination'])->withCount(['parcels' => fn ($q) => $q->whereNull('removed_at')]);
        $selected = $request->filled('bag') ? (clone $query)->findOrFail($request->query('bag')) : null;
        $handling = app(CargoHandlingService::class);
        [$activeHub] = $eligibility->hubContext($request);
        $summary = fn (MotherBag $bag) => $bag->only(['id', 'reference', 'status', 'seal_number', 'version', 'source_hub_id', 'destination_hub_id', 'manifest_id', 'parcels_count', 'capacity_preset'])
            + ['physical_tag' => $bag->physical_tag, 'packing_policy_version' => $bag->packing_policy_version,
                'capacity' => $handling->available() ? $handling->capacity($bag) : null,
                'source' => $bag->source->only(['id', 'name', 'code', 'tier', 'latitude', 'longitude']), 'destination' => $bag->destination->only(['id', 'name', 'code', 'tier', 'latitude', 'longitude'])];
        $detail = $selected ? $this->selectedDetail($request, $selected, $actor, $eligibility, $summary) : null;

        return Inertia::render('Hub/MotherBags', [
            'bags' => (clone $query)->latest()->paginate(20)->withQueryString()->through($summary), 'selectedBag' => $detail,
            'activeHubId' => $activeHub?->id,
            'bagPresets' => $handling->presets(),
            'hubs' => $hubs->map(fn ($hub) => $hub->only(['id', 'name', 'code', 'tier', 'logistics_company_id', 'parent_hub_id', 'latitude', 'longitude', 'address', 'city_municipality', 'province']) + [
                'canScan' => $eligibility->canScan($actor, $hub),
                'canPackDispatch' => $eligibility->canPackDispatch($actor, $hub),
                'canIntake' => $eligibility->canIntake($actor, $hub),
                'jobRole' => $eligibility->jobRole($actor, $hub),
            ]),
            'manifests' => LogisticsManifest::whereIn('source_hub_id', $stations->pluck('id'))->where('status', 'draft')
                ->with(['vehicle', 'driver'])->get()->map(fn ($manifest) => $manifest->only(['id', 'reference', 'source_hub_id', 'destination_hub_id'])
                    + ['vehicle_plate' => $manifest->vehicle?->plate_number, 'driver_name' => $manifest->driverName()]),
            'dispatchVehicles' => $selected && $selected->source ? MotherBagService::dispatchVehicles($selected->source, $selected->destination) : [],
            'packingAvailable' => $handling->available(), 'packingToken' => (string) Str::uuid(), 'commandToken' => (string) Str::uuid(),
            'creationToken' => (string) Str::uuid(), 'basePath' => $request->is('hub/*') ? '/hub/mother-bags' : '/mother-bags',
        ]);
    }

    private function selectedDetail(Request $request, MotherBag $selected, $actor, LogisticsEligibilityService $eligibility, callable $summary): array
    {
        $manifestService = app(LogisticsManifestService::class);
        $manifest = $selected->manifest_id ? LogisticsManifest::with('destinationHub')->find($selected->manifest_id) : null;
        $manifestReceipt = $manifest ? [
            'id' => $manifest->id,
            'reference' => $manifest->reference,
            'version' => $manifest->version,
            'status' => $manifest->status,
            'canReceive' => $actor->isLogistics() && $eligibility->canScan($actor, $manifest->destinationHub),
            'canClose' => $manifestService->canManageAtHub($actor, $manifest->destinationHub),
            'counts' => $manifestService->receiptCounts($manifest),
            'hasDiscrepancies' => $manifestService->openDiscrepancies($manifest)->isNotEmpty(),
            'reviewedHold' => app(HandoverHoldService::class)->manifestParcelIds($manifest) !== [],
            'basePath' => $request->is('hub/*') ? '/hub/manifests' : '/manifests',
        ] : null;

        return $summary($selected) + [
            'canPack' => $eligibility->canPackDispatch($actor, $selected->source),
            'canOpen' => $eligibility->canIntake($actor, $selected->destination),
            'sourceJobRole' => $eligibility->jobRole($actor, $selected->source),
            'destinationJobRole' => $eligibility->jobRole($actor, $selected->destination),
            'manifestReceipt' => $manifestReceipt,
            'parcels' => $selected->parcels()->with('delivery')->get()->map(fn ($member) => [
                'handling' => $member->handling_snapshot, 'id' => $member->delivery_id, 'tracking_number' => $member->delivery->tracking_number,
                'status' => $member->delivery->status, 'removed' => $member->removed_at !== null, 'received' => $member->received_at !== null,
            ]),
            'events' => DB::table('mother_bag_events')->join('users', 'users.id', '=', 'mother_bag_events.actor_id')
                ->where('mother_bag_id', $selected->id)->orderByDesc('mother_bag_events.id')
                ->get(['event_type', 'barcode_scanned', 'users.name as actor', 'mother_bag_events.created_at']),
        ];
    }

    public function store(Request $request, MotherBagService $service)
    {
        try {
            $bag = $service->create($request->user(), $request->all());
        } catch (DomainException $error) {
            return $request->expectsJson() ? response()->json(['message' => $error->getMessage()], 409) : back()->withErrors(['bag' => $error->getMessage()]);
        }

        return redirect(($request->is('hub/*') ? '/hub/mother-bags' : '/mother-bags').'?bag='.$bag->id)->with('success', 'Mother Bag created. Scan its parcels before sealing.');
    }

    public function pack(Request $request, MotherBagService $service)
    {
        try {
            $bag = $service->pack($request->user(), $request->all());
        } catch (DomainException $error) {
            return $request->expectsJson() ? response()->json(['message' => $error->getMessage()], 409) : back()->withErrors(['packing' => $error->getMessage()]);
        }
        if ($request->expectsJson()) {
            return response()->json(['bag' => $bag->only(['id', 'reference', 'status', 'version', 'physical_tag']), 'capacity' => app(CargoHandlingService::class)->capacity($bag)]);
        }

        return redirect(($request->is('hub/*') ? '/hub/mother-bags' : '/mother-bags').'?bag='.$bag->id)->with('success', 'Parcel assigned to its open bag. Place it inside before sealing.');
    }

    public function dispatch(Request $request, MotherBag $bag, MotherBagService $service)
    {
        try {
            $result = $service->dispatchBag($bag, $request->user(), $request->all());
        } catch (DomainException|AuthorizationException $error) {
            return $request->expectsJson() ? response()->json(['message' => $error->getMessage()], 409) : back()->withErrors(['bag' => $error->getMessage()]);
        }
        if ($request->expectsJson()) {
            return response()->json(['bag' => $result['bag']->only(['id', 'reference', 'status', 'version']), 'manifest' => $result['manifest']->only(['id', 'reference', 'status'])]);
        }

        return back()->with('success', "Bag sealed and on its way · {$result['manifest']->reference}");
    }

    public function command(Request $request, MotherBag $bag, string $action, MotherBagService $service)
    {
        try {
            $bag = $service->command($bag, $request->user(), $action, $request->all());
        } catch (DomainException $error) {
            return $request->expectsJson() ? response()->json(['message' => $error->getMessage()], 409) : back()->withErrors(['bag' => $error->getMessage()]);
        }

        if ($request->expectsJson()) {
            return response()->json(['bag' => $bag->only(['id', 'reference', 'status', 'version', 'physical_tag'])]);
        }

        return back()->with('success', match ($action) {
            'add' => 'Parcel scanned into the bag.', 'remove' => 'Parcel removed with its reason recorded.',
            'seal' => 'Bag sealed. Its parcel list is locked.', 'reopen' => 'Bag reopened. Use a new seal when ready.',
            'load' => 'Master tag scanned. Every bag member is now on the manifest.',
            'unload' => 'The complete sealed bag was removed from the draft manifest.',
            'open' => $bag->status === 'received' ? 'Seal verified. The bag arrived and its recorded parcel receipts are complete.' : 'Seal verified and bag opened. Scan each parcel at receiving.',
        });
    }
}
