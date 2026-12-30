<?php

namespace Tests\Feature\Admin;

use App\Models\KycDecision;
use App\Models\Product;
use App\Models\ProductModerationDecision;
use App\Models\Shop;
use App\Models\ShopReviewDecision;
use App\Models\User;
use App\Services\AccountRestrictionService;
use App\Services\ProductModerationService;
use App\Services\ShopReviewService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Inertia;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\InteractsWithKycReviews;
use Tests\TestCase;

class AdminBulkModerationTest extends TestCase
{
    use InteractsWithKycReviews;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public static function portals(): array
    {
        return [['/admin'], ['http://admin.localhost']];
    }

    private function productWithToken(Shop $shop, string $status = 'active', bool $restricted = false): array
    {
        $product = Product::factory()->create([
            'shop_id' => $shop->id,
            'category_id' => $shop->root_category_id,
            'status' => $status,
            'price' => '250.00',
            'stock' => 10,
            'variants' => null,
            'compliance_restricted' => $restricted,
        ]);
        $token = app(AccountRestrictionService::class)->token(app(ProductModerationService::class)->state($product->fresh()));

        return [$product, $token];
    }

    private function pendingApplicant(string $role = 'buyer'): User
    {
        static $phoneSequence = 1000001;
        $user = User::factory()->pendingKyc()->create([
            'role' => $role,
            'status' => 'pending_approval',
            'kyc_status' => 'pending_approval',
            'birthday' => '1998-04-15',
            'phone' => '+63917'.($phoneSequence++),
            'address' => '142 Mabini Street',
            'city' => 'Manila',
        ]);
        if ($role === 'seller') {
            Shop::create([
                'user_id' => $user->id,
                'root_category_id' => $this->validMasterCategory()->id,
                'name' => 'Bulk Applicant Shop '.$user->id,
                'slug' => 'bulk-applicant-shop-'.$user->id,
                'phone' => $user->phone,
                'address' => $user->address,
                'city' => $user->city,
                'status' => 'pending',
            ]);
        }
        $this->addKycEvidence($user);

        return $user->fresh();
    }

    private function pendingShop(string $name): Shop
    {
        $seller = User::factory()->seller()->create(['birthday' => '1994-09-20']);
        $this->addKycEvidence($seller);

        return Shop::create([
            'user_id' => $seller->id,
            'name' => $name,
            'slug' => strtolower(str_replace(' ', '-', $name)).'-'.$seller->id,
            'root_category_id' => $this->validMasterCategory()->id,
            'phone' => '+639171234567',
            'address' => '88 Kalayaan Avenue',
            'city' => 'Quezon City',
            'status' => 'pending',
            'review_status' => 'pending_approval',
            'review_submitted_at' => now(),
            'business_permit_path' => $seller->getRawOriginal('business_permit_path'),
        ]);
    }

    private function shopToken(Shop $shop): string
    {
        $service = app(ShopReviewService::class);

        return $service->token($service->submission($shop->fresh()));
    }

    private function inspectShop(User $admin, Shop $shop): void
    {
        foreach (['id', 'permit'] as $document) {
            $this->actingAs($admin)->get('/shop-verification-documents/'.$shop->id.'/'.$document.'.pdf')->assertOk();
        }
    }

    #[DataProvider('portals')]
    public function test_product_directory_exposes_exact_source_token_without_extra_private_fields(string $base): void
    {
        $admin = User::factory()->admin()->create();
        $shop = Shop::factory()->approved()->create();
        [$product, $expectedToken] = $this->productWithToken($shop);

        $this->get('/')->assertOk();
        $response = $this->actingAs($admin)
            ->withHeaders(['X-Inertia' => 'true', 'X-Inertia-Version' => Inertia::getVersion() ?? ''])
            ->get($base.'/products')
            ->assertOk();

        $row = collect($response->json('props.products.data'))->firstWhere('id', $product->id);
        $this->assertNotNull($row);
        $this->assertSame($expectedToken, $row['source_token']);
        $this->assertSame(['remove'], $row['moderation_actions']);
        $this->assertTrue($row['moderation_eligible']);
        $this->assertSame(['id', 'name'], array_keys($row['shop']));
        $this->assertArrayNotHasKey('description', $row);
    }

    #[DataProvider('portals')]
    public function test_bulk_product_moderation_restricts_reinstates_and_writes_immutable_history(string $base): void
    {
        $admin = User::factory()->admin()->create();
        $shop = Shop::factory()->approved()->create();
        [$first, $firstToken] = $this->productWithToken($shop);
        [$second, $secondToken] = $this->productWithToken($shop);

        $removeResponse = $this->actingAs($admin)->postJson($base.'/products/moderation/bulk', [
            'action' => 'remove',
            'reason' => 'Listings require updated safety labeling before purchase.',
            'items' => [
                ['id' => $first->id, 'source_token' => $firstToken],
                ['id' => $second->id, 'source_token' => $secondToken],
            ],
        ])->assertOk();

        $removeResponse
            ->assertJsonPath('succeeded_count', 2)
            ->assertJsonPath('conflict_count', 0)
            ->assertJsonPath('failed_count', 0);

        $this->assertTrue($first->fresh()->compliance_restricted);
        $this->assertTrue($second->fresh()->compliance_restricted);
        $this->assertSame(1, $first->fresh()->moderation_version);
        $this->assertSame(1, $second->fresh()->moderation_version);
        $this->assertDatabaseCount('product_moderation_decisions', 2);

        $firstReinstateToken = app(AccountRestrictionService::class)->token(app(ProductModerationService::class)->state($first->fresh()));
        $secondReinstateToken = app(AccountRestrictionService::class)->token(app(ProductModerationService::class)->state($second->fresh()));
        $priorFirstId = ProductModerationDecision::where('product_id', $first->id)->value('id');

        $this->postJson($base.'/products/moderation/bulk', [
            'action' => 'reinstate',
            'reason' => 'Updated safety labeling has been verified for both listings.',
            'items' => [
                ['id' => $first->id, 'source_token' => $firstReinstateToken],
                ['id' => $second->id, 'source_token' => $secondReinstateToken],
            ],
        ])->assertOk()
            ->assertJsonPath('succeeded_count', 2)
            ->assertJsonPath('conflict_count', 0)
            ->assertJsonPath('failed_count', 0);

        $this->assertFalse($first->fresh()->compliance_restricted);
        $this->assertFalse($second->fresh()->compliance_restricted);
        $this->assertDatabaseCount('product_moderation_decisions', 4);
        $this->assertSame(
            $priorFirstId,
            ProductModerationDecision::where('product_id', $first->id)->latest('id')->value('prior_decision_id')
        );
    }

    public function test_bulk_product_moderation_handles_partial_stale_conflict_without_overwriting_stale_row(): void
    {
        $admin = User::factory()->admin()->create();
        $shop = Shop::factory()->approved()->create();
        [$freshProduct, $freshToken] = $this->productWithToken($shop);
        [$staleProduct, $staleToken] = $this->productWithToken($shop);

        $staleProduct->update(['name' => 'Seller Edited Listing']);

        $response = $this->actingAs($admin)->postJson('/admin/products/moderation/bulk', [
            'action' => 'remove',
            'reason' => 'Compliance review requires temporary pause on these items.',
            'items' => [
                ['id' => $freshProduct->id, 'source_token' => $freshToken],
                ['id' => $staleProduct->id, 'source_token' => $staleToken],
            ],
        ])->assertOk();

        $response
            ->assertJsonPath('succeeded_count', 1)
            ->assertJsonPath('conflict_count', 1)
            ->assertJsonPath('failed_count', 0);

        $results = collect($response->json('results'))->keyBy('id');
        $this->assertSame('succeeded', $results[$freshProduct->id]['status']);
        $this->assertSame('conflict', $results[$staleProduct->id]['status']);
        $this->assertSame(409, $results[$staleProduct->id]['code']);

        $this->assertTrue($freshProduct->fresh()->compliance_restricted);
        $this->assertFalse($staleProduct->fresh()->compliance_restricted);
        $this->assertDatabaseCount('product_moderation_decisions', 1);

        $this->postJson('/admin/products/moderation/bulk', [
            'action' => 'remove',
            'reason' => 'Retry with only the stale token to verify conflict status.',
            'items' => [['id' => $staleProduct->id, 'source_token' => $staleToken]],
        ])->assertConflict()
            ->assertJsonPath('succeeded_count', 0)
            ->assertJsonPath('conflict_count', 1);
    }

    public function test_bulk_product_moderation_rejects_unauthorized_roles_and_invalid_inputs(): void
    {
        $admin = User::factory()->admin()->create();
        $shop = Shop::factory()->approved()->create();
        [$product, $token] = $this->productWithToken($shop);

        foreach (['buyer', 'seller', 'courier', 'logistics'] as $role) {
            $this->actingAs(User::factory()->create(['role' => $role]))
                ->postJson('/admin/products/moderation/bulk', [
                    'action' => 'remove',
                    'reason' => 'Attempted unauthorized bulk moderation.',
                    'items' => [['id' => $product->id, 'source_token' => $token]],
                ])->assertForbidden();
        }

        $this->actingAs($admin)->postJson('/admin/products/moderation/bulk', [
            'action' => 'remove',
            'reason' => 'bad',
            'items' => [['id' => $product->id, 'source_token' => $token]],
        ])->assertUnprocessable()->assertJsonValidationErrors('reason');

        $this->actingAs($admin)->postJson('/admin/products/moderation/bulk', [
            'action' => 'remove',
            'reason' => 'Valid reason text for prohibited field check.',
            'status' => 'draft',
            'items' => [['id' => $product->id, 'source_token' => $token]],
        ])->assertUnprocessable()->assertJsonValidationErrors('status');

        $this->actingAs($admin)->postJson('/admin/products/moderation/bulk', [
            'action' => 'remove',
            'reason' => 'Valid reason text for duplicate id check.',
            'items' => [
                ['id' => $product->id, 'source_token' => $token],
                ['id' => $product->id, 'source_token' => $token],
            ],
        ])->assertUnprocessable()->assertJsonValidationErrors('items.0.id');

        $admin->update(['status' => 'suspended']);
        $this->actingAs($admin)->postJson('/admin/products/moderation/bulk', [
            'action' => 'remove',
            'reason' => 'Suspended admin cannot moderate listings.',
            'items' => [['id' => $product->id, 'source_token' => $token]],
        ])->assertForbidden();

        $this->assertDatabaseCount('product_moderation_decisions', 0);
    }

    #[DataProvider('portals')]
    public function test_bulk_kyc_reject_records_individual_decisions_and_handles_stale_conflicts(string $base): void
    {
        $admin = User::factory()->admin()->create();
        $first = $this->pendingApplicant('buyer');
        $second = $this->pendingApplicant('buyer');
        $stale = $this->pendingApplicant('buyer');

        $firstToken = $this->kycPayload($first)['review_token'];
        $secondToken = $this->kycPayload($second)['review_token'];
        $staleToken = $this->kycPayload($stale)['review_token'];
        $stale->update(['city' => 'Davao City']);

        $response = $this->actingAs($admin)->postJson($base.'/kyc/bulk', [
            'action' => 'rejected',
            'reason' => 'Uploaded government ID scan is unreadable; submit a clear copy.',
            'items' => [
                ['id' => $first->id, 'review_token' => $firstToken],
                ['id' => $second->id, 'review_token' => $secondToken],
                ['id' => $stale->id, 'review_token' => $staleToken],
            ],
        ])->assertOk();

        $response
            ->assertJsonPath('succeeded_count', 2)
            ->assertJsonPath('conflict_count', 1)
            ->assertJsonPath('failed_count', 0);

        $this->assertSame('rejected', $first->fresh()->kyc_status);
        $this->assertSame('rejected', $second->fresh()->kyc_status);
        $this->assertSame('pending_approval', $stale->fresh()->kyc_status);
        $this->assertSame(2, KycDecision::count());
    }

    public function test_bulk_kyc_approve_never_bypasses_per_applicant_document_inspection(): void
    {
        $admin = User::factory()->admin()->create();
        $inspected = $this->pendingApplicant('buyer');
        $uninspected = $this->pendingApplicant('buyer');

        $this->inspectKycEvidence($admin, $inspected);

        $response = $this->actingAs($admin)->postJson('/admin/kyc/bulk', [
            'action' => 'approved',
            'evidence_confirmed' => true,
            'items' => [
                ['id' => $inspected->id, 'review_token' => $this->kycPayload($inspected)['review_token']],
                ['id' => $uninspected->id, 'review_token' => $this->kycPayload($uninspected)['review_token']],
            ],
        ])->assertOk();

        $response
            ->assertJsonPath('succeeded_count', 1)
            ->assertJsonPath('failed_count', 1);

        $results = collect($response->json('results'))->keyBy('id');
        $this->assertSame('succeeded', $results[$inspected->id]['status']);
        $this->assertSame('failed', $results[$uninspected->id]['status']);
        $this->assertSame(422, $results[$uninspected->id]['code']);

        $this->assertSame('approved', $inspected->fresh()->kyc_status);
        $this->assertSame('pending_approval', $uninspected->fresh()->kyc_status);
        $this->assertSame(1, KycDecision::count());

        $this->actingAs(User::factory()->seller()->create())->postJson('/admin/kyc/bulk', [
            'action' => 'rejected',
            'reason' => 'Unauthorized role attempt.',
            'items' => [['id' => $uninspected->id, 'review_token' => $this->kycPayload($uninspected)['review_token']]],
        ])->assertForbidden();

        $this->actingAs($admin)->postJson('/admin/kyc/bulk', [
            'action' => 'rejected',
            'reason' => 'no',
            'items' => [['id' => $uninspected->id, 'review_token' => $this->kycPayload($uninspected)['review_token']]],
        ])->assertUnprocessable()->assertJsonValidationErrors('reason');
    }

    #[DataProvider('portals')]
    public function test_bulk_shop_reject_records_individual_decisions_and_handles_stale_conflicts(string $base): void
    {
        $admin = User::factory()->admin()->create();
        $first = $this->pendingShop('Harbor Craft');
        $stale = $this->pendingShop('River Linen');

        $firstToken = $this->shopToken($first);
        $staleToken = $this->shopToken($stale);
        $stale->update(['name' => 'River Linen Updated']);

        $response = $this->actingAs($admin)->postJson($base.'/shops/bulk', [
            'action' => 'rejected',
            'reason' => 'Business permit copy is incomplete. Upload the signed current permit.',
            'items' => [
                ['id' => $first->id, 'review_token' => $firstToken],
                ['id' => $stale->id, 'review_token' => $staleToken],
            ],
        ])->assertOk();

        $response
            ->assertJsonPath('succeeded_count', 1)
            ->assertJsonPath('conflict_count', 1)
            ->assertJsonPath('failed_count', 0);

        $this->assertSame('rejected', $first->fresh()->review_status);
        $this->assertSame('pending_approval', $stale->fresh()->review_status);
        $this->assertSame(1, ShopReviewDecision::count());
    }

    public function test_bulk_shop_approve_never_bypasses_per_shop_document_inspection_and_enforces_auth(): void
    {
        $admin = User::factory()->admin()->create();
        $inspected = $this->pendingShop('Cebu Weave');
        $uninspected = $this->pendingShop('Bicol Clay');

        $this->inspectShop($admin, $inspected);

        $response = $this->actingAs($admin)->postJson('/admin/shops/bulk', [
            'action' => 'approved',
            'evidence_confirmed' => true,
            'items' => [
                ['id' => $inspected->id, 'review_token' => $this->shopToken($inspected)],
                ['id' => $uninspected->id, 'review_token' => $this->shopToken($uninspected)],
            ],
        ])->assertOk();

        $response
            ->assertJsonPath('succeeded_count', 1)
            ->assertJsonPath('failed_count', 1);

        $this->assertSame('approved', $inspected->fresh()->review_status);
        $this->assertSame('active', $inspected->fresh()->status);
        $this->assertSame('pending_approval', $uninspected->fresh()->review_status);
        $this->assertSame('pending', $uninspected->fresh()->status);
        $this->assertSame(1, ShopReviewDecision::count());

        $this->actingAs(User::factory()->buyer()->create())->postJson('/admin/shops/bulk', [
            'action' => 'approved',
            'evidence_confirmed' => true,
            'items' => [['id' => $uninspected->id, 'review_token' => $this->shopToken($uninspected)]],
        ])->assertForbidden();

        $this->actingAs($admin)->postJson('/admin/shops/bulk', [
            'action' => 'approved',
            'items' => [['id' => $uninspected->id, 'review_token' => $this->shopToken($uninspected)]],
        ])->assertUnprocessable()->assertJsonValidationErrors('evidence_confirmed');

        $this->actingAs($admin)->postJson('/admin/shops/bulk', [
            'action' => 'rejected',
            'reason' => 'abc',
            'items' => [['id' => $uninspected->id, 'review_token' => $this->shopToken($uninspected)]],
        ])->assertUnprocessable()->assertJsonValidationErrors('reason');
    }
}
