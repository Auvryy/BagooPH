<?php

namespace Tests\Concerns;

use App\Models\LogisticsCompany;
use App\Models\LogisticsHub;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Support\Str;

trait InteractsWithCheckoutNetwork
{
    /** @param array<string, string> $destinations City => province. */
    private function createCheckoutNetwork(Shop $shop, array $destinations, string $originProvince = 'Metro Manila'): void
    {
        $owner = User::factory()->create(['role' => 'logistics', 'status' => 'active', 'kyc_status' => 'approved']);
        $company = LogisticsCompany::create([
            'user_id' => $owner->id, 'name' => 'Bagoo Checkout Network',
            'slug' => 'bagoo-checkout-network', 'code' => 'CHECKOUT', 'status' => 'active', 'is_active' => true,
        ]);

        $normalize = static fn (string $value): string => (string) Str::of(Str::ascii($value))
            ->lower()
            ->replaceMatches('/[^a-z0-9]+/', ' ')
            ->squish();
        $cityKey = static fn (string $place): string => (string) preg_replace(
            '/^(?:city|municipality) of | (?:city|municipality)$/',
            '',
            $normalize(Str::before($place, ','))
        );

        $cities = [];
        $seen = [];
        foreach ([$shop->city => $originProvince] + $destinations as $city => $province) {
            $dedupeKey = $normalize($province).'|'.$cityKey((string) $city);
            if (isset($seen[$dedupeKey])) {
                continue;
            }
            $seen[$dedupeKey] = true;
            $cities[$city] = $province;
        }
        foreach (array_values(array_unique(array_values($cities))) as $index => $province) {
            LogisticsHub::create([
                'logistics_company_id' => $company->id, 'name' => $province.' Mother Hub', 'code' => 'CHECKOUT-MH-'.$index,
                'tier' => 'regional_mother_hub', 'province' => $province,
                'city_municipality' => array_search($province, $cities, true),
                'address' => '100 Mother Hub Road', 'is_active' => true,
            ]);
        }

        foreach (array_keys($cities) as $index => $city) {
            LogisticsHub::create([
                'logistics_company_id' => $company->id, 'name' => $city.' Bayan Hub', 'code' => 'CHECKOUT-BH-'.$index,
                'tier' => 'local_bayan_hub', 'province' => $cities[$city], 'city_municipality' => $city,
                'address' => '100 Bayan Hub Road', 'is_active' => true,
            ]);
        }
    }
}
