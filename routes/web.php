<?php

use App\Http\Controllers\AccountEmailController;
use App\Http\Controllers\AccountEnforcementController;
use App\Http\Controllers\AccountReviewController;
use App\Http\Controllers\AccountSessionController;
use App\Http\Controllers\AddressLocationController;
use App\Http\Controllers\Admin\AccountClosureController;
use App\Http\Controllers\Admin\AccountRestrictionController;
use App\Http\Controllers\Admin\AdminDashboardController;
use App\Http\Controllers\Admin\AdminKycController;
use App\Http\Controllers\Admin\AdminShopReviewController;
use App\Http\Controllers\Admin\AdvertisementController as AdminAdvertisementController;
use App\Http\Controllers\Admin\SaleEventController as AdminSaleEventController;
use App\Http\Controllers\Admin\LogisticsHubController;
use App\Http\Controllers\Admin\ProductModerationController;
use App\Http\Controllers\Admin\VoucherCampaignController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Auth\PasswordController;
use App\Http\Controllers\Auth\RegisteredUserController;
use App\Http\Controllers\Buyer\AdvertisementController as BuyerAdvertisementController;
use App\Http\Controllers\Buyer\AppAssociationController;
use App\Http\Controllers\Buyer\BuyAgainController;
use App\Http\Controllers\Buyer\BuyerCampaignController;
use App\Http\Controllers\Buyer\BuyerDeliveryFeedbackController;
use App\Http\Controllers\Buyer\BuyerDisputeController;
use App\Http\Controllers\Buyer\BuyerHomeController;
use App\Http\Controllers\Buyer\BuyerProductController;
use App\Http\Controllers\Buyer\BuyerProfileController;
use App\Http\Controllers\Buyer\BuyerReviewController;
use App\Http\Controllers\Buyer\CartController;
use App\Http\Controllers\Buyer\CheckoutController;
use App\Http\Controllers\Buyer\CustomerServiceAssistantController;
use App\Http\Controllers\Buyer\MobileCapabilitiesController;
use App\Http\Controllers\Buyer\OrderHistoryController;
use App\Http\Controllers\Buyer\PickupClaimController;
use App\Http\Controllers\Buyer\SavedProductController;
use App\Http\Controllers\Buyer\ShopFollowController;
use App\Http\Controllers\Buyer\VoucherController;
use App\Http\Controllers\BuyerReturnController;
use App\Http\Controllers\BuyerReturnCustodyController;
use App\Http\Controllers\BuyerReturnLiabilityController;
use App\Http\Controllers\BuyerReturnMoneyController;
use App\Http\Controllers\BuyerReturnRecoveryController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\CodCashController;
use App\Http\Controllers\Courier\CourierDeliveryController;
use App\Http\Controllers\Courier\RiderCompanyRequestController;
use App\Http\Controllers\ExceptionOversightController;
use App\Http\Controllers\FinancialOversightController;
use App\Http\Controllers\Governance\GovernanceModerationController;
use App\Http\Controllers\Governance\ResourceRestrictionController;
use App\Http\Controllers\GovernanceHistoryController;
use App\Http\Controllers\IdentityCorrectionController;
use App\Http\Controllers\Logistics\CompanySetupController;
use App\Http\Controllers\Logistics\DeliveryRecoveryController;
use App\Http\Controllers\Logistics\HandoverIssueController;
use App\Http\Controllers\Logistics\HandoverRecoveryController;
use App\Http\Controllers\Logistics\HubTeamController;
use App\Http\Controllers\Logistics\LogisticsHubWorkstationController;
use App\Http\Controllers\Logistics\LogisticsManifestController;
use App\Http\Controllers\Logistics\MotherBagController;
use App\Http\Controllers\Logistics\ParcelRecoveryController;
use App\Http\Controllers\Logistics\RestrictedCustodyRecoveryController;
use App\Http\Controllers\Logistics\RiderCompanyIntakeController;
use App\Http\Controllers\Logistics\RiderCompanyOfferController;
use App\Http\Controllers\Logistics\ShipmentLossIntakeController;
use App\Http\Controllers\LogisticsEarningsController;
use App\Http\Controllers\MarketplaceController;
use App\Http\Controllers\Monitoring\SlaMonitoringController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\OrderCancellationController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PromotionContentAssistantController;
/*
|--------------------------------------------------------------------------
| Subdomain Routing (bagooph.shop, seller.*, courier.*, hub.*, admin.*)
|--------------------------------------------------------------------------
*/
use App\Http\Controllers\PublicTrackingController;
use App\Http\Controllers\RegistrationPolicyController;
use App\Http\Controllers\Seller\ProductSaleController;
use App\Http\Controllers\Seller\PromotionController as SellerPromotionController;
use App\Http\Controllers\Seller\SaleEventController as SellerSaleEventController;
use App\Http\Controllers\Seller\SellerAiAssistantController;
use App\Http\Controllers\Seller\SellerDashboardController;
use App\Http\Controllers\Seller\SellerDisputeController;
use App\Http\Controllers\Seller\SellerOrderController;
use App\Http\Controllers\Seller\SellerProductController;
use App\Http\Controllers\Seller\SellerReviewController;
use App\Http\Controllers\Seller\SellerShopController;
use App\Http\Controllers\Seller\SellerStoreTagController;
use App\Http\Controllers\Seller\SellerTagAssistantController;
use App\Http\Controllers\Seller\SellerVoucherController;
use App\Http\Controllers\SellerSettlementController;
use App\Http\Controllers\ShipmentFinancialController;
use App\Http\Controllers\ShipmentLossController;
use App\Http\Controllers\ShopVerificationDocumentController;
use App\Http\Controllers\SitemapController;
use App\Http\Controllers\VerificationDocumentController;
use App\Http\Controllers\WalletController;
use App\Http\Controllers\WalletProceedsController;
use App\Http\Controllers\WalletRefundCreditController;
use App\Http\Middleware\AdvertisementResponseHeaders;
use App\Http\Middleware\RoleMiddleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

$baseDomains = array_unique(array_filter([
    env('APP_DOMAIN'),
    'bagooph.shop',
    'localhost',
]));

Route::get('/address-locations', AddressLocationController::class)->middleware('throttle:120,1')->name('address-locations');

Route::get('/buyer/mobile-capabilities', MobileCapabilitiesController::class)
    ->middleware('throttle:60,1,buyer-mobile-capabilities')->name('buyer.mobile-capabilities');

Route::get('/.well-known/assetlinks.json', [AppAssociationController::class, 'android'])->withoutMiddleware('web')->name('buyer.mobile-links.android');
Route::get('/.well-known/apple-app-site-association', [AppAssociationController::class, 'apple'])->withoutMiddleware('web')->name('buyer.mobile-links.apple');

$registerResourceRestrictionRoutes = function () {
    Route::get('/resources', [ResourceRestrictionController::class, 'index'])->name('resources.index');
    Route::get('/resources/{type}/{resource}', [ResourceRestrictionController::class, 'show'])
        ->where('type', 'shop|company|hub|handler|fleet')->whereNumber('resource')->name('resources.show');
    Route::post('/resources/{type}/{resource}', [ResourceRestrictionController::class, 'store'])
        ->where('type', 'shop|company|hub|handler|fleet')->whereNumber('resource')->name('resources.store');
};

$registerCodRoutes = function (bool $named = false) {
    $routes = [
        'index' => Route::get('/cod', [CodCashController::class, 'index']),
        'legacy' => Route::post('/cod/legacy/{delivery}', [CodCashController::class, 'legacy'])->whereNumber('delivery'),
        'show' => Route::get('/cod/{account}', [CodCashController::class, 'show'])->whereNumber('account'),
        'command' => Route::post('/cod/{account}/{action}', [CodCashController::class, 'command'])->whereNumber('account')
            ->where('action', 'offer|receive|cancel|adjust|reconcile|authorize-recovery'),
    ];
    if ($named) {
        foreach ($routes as $name => $route) {
            $route->name('cod.'.$name);
        }
    }
};

$registerParcelRecoveryRoutes = function (bool $named = false) {
    $routes = [
        'index' => Route::get('/parcel-recovery', [ParcelRecoveryController::class, 'index']),
        'show' => Route::get('/parcel-recovery/{observation}', [ParcelRecoveryController::class, 'show'])->whereNumber('observation'),
        'authorize' => Route::post('/parcel-recovery/{observation}/authorize', [ParcelRecoveryController::class, 'authorize'])->whereNumber('observation'),
        'command' => Route::post('/parcel-recovery/{observation}/{action}', [ParcelRecoveryController::class, 'command'])->whereNumber('observation')->where('action', 'intake|withdraw'),
    ];
    if ($named) {
        foreach ($routes as $name => $route) {
            $route->name('parcel-recovery.'.$name);
        }
    }
};

Route::get('/terms/{version?}', [RegistrationPolicyController::class, 'terms'])->name('terms');
Route::get('/privacy/{version?}', [RegistrationPolicyController::class, 'privacy'])->name('privacy');

Route::get('/cash-handover/sign-in', [CodCashController::class, 'login'])->name('cash.login');
Route::post('/cash-handover/sign-in', [CodCashController::class, 'signIn'])->middleware('throttle:10,1')->name('cash.sign-in');
Route::middleware(['auth', 'verified'])->prefix('cash-handover')->name('cash.')->group(function () {
    Route::get('/', [CodCashController::class, 'index'])->name('index');
    Route::post('/legacy/{delivery}', [CodCashController::class, 'legacy'])->whereNumber('delivery')->name('legacy');
    Route::get('/{account}', [CodCashController::class, 'show'])->whereNumber('account')->name('show');
    Route::post('/{account}/{action}', [CodCashController::class, 'command'])->whereNumber('account')
        ->where('action', 'offer|receive|cancel|adjust|reconcile|authorize-recovery')->name('command');
});

Route::middleware('auth')->get('/verification-documents/{user}/{document}', [VerificationDocumentController::class, 'show'])
    ->name('verification-documents.show');

Route::middleware(['auth', 'verified'])->prefix('handover-issues')->name('handover-issues.')->group(function () {
    Route::get('/', [HandoverIssueController::class, 'index'])->name('index');
    Route::post('/', [HandoverIssueController::class, 'store'])->middleware('throttle:10,1')->name('store');
    Route::get('/{issue}', [HandoverIssueController::class, 'show'])->whereNumber('issue')->name('show');
    Route::get('/{issue}/evidence', [HandoverIssueController::class, 'evidence'])->whereNumber('issue')->name('evidence');
    Route::post('/{issue}/review', [HandoverIssueController::class, 'review'])->whereNumber('issue')->middleware('throttle:20,1')->name('review');
    Route::post('/{issue}/confirm-fulfillment', [HandoverRecoveryController::class, 'fulfillment'])->whereNumber('issue')->middleware('throttle:10,1')->name('fulfillment');
    Route::post('/{issue}/authorize-recovery', [HandoverRecoveryController::class, 'authorize'])->whereNumber('issue')->middleware('throttle:10,1')->name('authorize');
    Route::post('/{issue}/authorize-hub-recovery', [HandoverRecoveryController::class, 'authorizeHub'])->whereNumber('issue')->middleware('throttle:10,1')->name('authorize-hub');
    Route::post('/recovery/{recoveryGrant}/acknowledge', [HandoverRecoveryController::class, 'acknowledge'])->whereNumber('recoveryGrant')->middleware('throttle:20,1')->name('acknowledge');
    Route::post('/recovery/{recoveryGrant}/receive', [HandoverRecoveryController::class, 'receive'])->whereNumber('recoveryGrant')->middleware('throttle:20,1')->name('receive');
    Route::post('/recovery/{recoveryGrant}/withdraw', [HandoverRecoveryController::class, 'withdraw'])->whereNumber('recoveryGrant')->middleware('throttle:10,1')->name('withdraw');
});

Route::middleware('auth')->group(function () {
    Route::middleware('verified')->prefix('wallet')->name('wallet.')->group(function () {
        Route::get('/proceeds', [WalletProceedsController::class, 'index'])->name('proceeds.index');
        Route::post('/proceeds/{order}', [WalletProceedsController::class, 'settle'])->whereNumber('order')->middleware('throttle:20,1')->name('proceeds.settle');
        Route::post('/proceeds/{order}/refund-returned', [WalletProceedsController::class, 'refundReturned'])->whereNumber('order')->middleware('throttle:20,1')->name('proceeds.refund-returned');
        Route::post('/credits', [WalletController::class, 'requestCredits'])->middleware('throttle:10,1')->name('credits.store');
        Route::get('/admin', [WalletController::class, 'admin'])->name('admin.index');
        Route::post('/credits/{credit}', [WalletController::class, 'reviewCredits'])->whereNumber('credit')->middleware('throttle:20,1')->name('credits.review');
        Route::get('/payments/{payment}', [WalletController::class, 'payment'])->whereNumber('payment')->name('payments.show');
        Route::post('/payments/{payment}/{action}', [WalletController::class, 'pay'])->whereNumber('payment')->where('action', 'pay|cancel')->middleware('throttle:30,1')->name('payments.command');
    });
    Route::get('/account/status', [AccountReviewController::class, 'status'])->name('account.status');
    Route::post('/account/review-requests', [AccountReviewController::class, 'store'])->middleware('throttle:10,1')->name('account.reviews.store');
    Route::middleware('verified')->prefix('financial-oversight')->name('financial-oversight.')->group(function () {
        Route::get('/', [FinancialOversightController::class, 'index'])->name('index');
        Route::get('/{order}', [FinancialOversightController::class, 'show'])->whereNumber('order')->name('show');
    });
    Route::middleware('verified')->prefix('seller-settlements')->name('settlements.')->group(function () {
        Route::get('/', [SellerSettlementController::class, 'index'])->name('index');
        Route::get('/{order}', [SellerSettlementController::class, 'show'])->whereNumber('order')->name('show');
        Route::get('/{order}/proof/{event}', [SellerSettlementController::class, 'proof'])->whereNumber(['order', 'event'])->name('proof');
        Route::post('/{order}/{action}', [SellerSettlementController::class, 'command'])->whereNumber('order')
            ->where('action', 'authorize|record-payment|adjust-reference|close-proceeds')->name('command');
    });
    Route::get('/exceptions', [ExceptionOversightController::class, 'index'])->name('exceptions.index');
    Route::get('/exceptions/attempt/{id}/proof', [ExceptionOversightController::class, 'proof'])->whereNumber('id')->name('exceptions.proof');
    Route::get('/exceptions/{kind}/{id}', [ExceptionOversightController::class, 'show'])->whereIn('kind', ['restriction', 'attempt', 'manifest', 'pickup'])->whereNumber('id')->name('exceptions.show');
    Route::post('/exceptions/{kind}/{id}', [ExceptionOversightController::class, 'decide'])->whereIn('kind', ['restriction', 'attempt', 'manifest', 'pickup'])->whereNumber('id')->name('exceptions.decide');
    Route::middleware('verified')->prefix('governance/monitoring')->name('monitoring.')->group(function () {
        Route::get('/', [SlaMonitoringController::class, 'index'])->name('index');
        Route::post('/pauses', [SlaMonitoringController::class, 'storePause'])->middleware('throttle:20,1')->name('pauses.store');
        Route::post('/pauses/{pause}/resume', [SlaMonitoringController::class, 'resumePause'])->whereNumber('pause')->middleware('throttle:20,1')->name('pauses.resume');
        Route::post('/dry-run', [SlaMonitoringController::class, 'dryRun'])->middleware('throttle:15,1')->name('dry-run');
        Route::post('/investigations', [SlaMonitoringController::class, 'storeInvestigation'])->middleware('throttle:20,1')->name('investigations.store');
        Route::post('/investigations/{investigation}/assign', [SlaMonitoringController::class, 'assignInvestigation'])->whereNumber('investigation')->middleware('throttle:20,1')->name('investigations.assign');
        Route::post('/investigations/{investigation}/finding', [SlaMonitoringController::class, 'addFinding'])->whereNumber('investigation')->middleware('throttle:30,1')->name('investigations.finding');
        Route::post('/investigations/{investigation}/recover', [SlaMonitoringController::class, 'recoverInvestigation'])->whereNumber('investigation')->middleware('throttle:20,1')->name('investigations.recover');
        Route::post('/investigations/{investigation}/confirm-loss', [SlaMonitoringController::class, 'confirmLossInvestigation'])->whereNumber('investigation')->middleware('throttle:15,1')->name('investigations.confirm-loss');
        Route::post('/investigations/{investigation}/close', [SlaMonitoringController::class, 'closeInvestigation'])->whereNumber('investigation')->middleware('throttle:20,1')->name('investigations.close');
        Route::post('/pickup-pauses', [SlaMonitoringController::class, 'storePickupPause'])->middleware('throttle:20,1')->name('pickup-pauses.store');
        Route::post('/pickup-pauses/{pause}/resume', [SlaMonitoringController::class, 'resumePickupPause'])->whereNumber('pause')->middleware('throttle:20,1')->name('pickup-pauses.resume');
        Route::post('/deliveries/{delivery}/reassign-rider', [SlaMonitoringController::class, 'reassignRider'])->whereNumber('delivery')->middleware('throttle:30,1')->name('deliveries.reassign-rider');
    });
    Route::get('/account/identity-corrections', [IdentityCorrectionController::class, 'show'])->name('identity-corrections.own');
    Route::get('/account/settings', [ProfileController::class, 'settings'])->name('account.settings');
    Route::get('/account/security', [AccountSessionController::class, 'index'])->name('account.security');
    Route::post('/account/security/code', [AccountSessionController::class, 'sendCode'])->middleware('throttle:5,1')->name('account.security.code');
    Route::post('/account/security/sessions/revoke-others', [AccountSessionController::class, 'others'])->middleware('throttle:10,1')->name('account.security.others');
    Route::post('/account/security/sessions/{session}/revoke', [AccountSessionController::class, 'revoke'])->whereUuid('session')->middleware('throttle:10,1')->name('account.security.revoke');
    Route::post('/account/emails/send', [AccountEmailController::class, 'send'])->middleware('throttle:10,1')->name('account.emails.send');
    Route::post('/account/emails/confirm', [AccountEmailController::class, 'confirm'])->middleware('throttle:20,1')->name('account.emails.confirm');
    Route::patch('/account/emails/{accountEmail}/preferred', [AccountEmailController::class, 'prefer'])->middleware('throttle:10,1')->name('account.emails.prefer');
    Route::delete('/account/emails/{accountEmail}', [AccountEmailController::class, 'destroy'])->middleware('throttle:10,1')->name('account.emails.destroy');
    Route::post('/account/identity-corrections', [IdentityCorrectionController::class, 'store'])->name('identity-corrections.store');
    Route::get('/identity-correction-documents/{correction}/{document}', [IdentityCorrectionController::class, 'document'])->name('identity-correction-documents.show');
});

Route::get('/custody-recovery/sign-in', [RestrictedCustodyRecoveryController::class, 'login'])->name('custody-recovery.login');
Route::post('/custody-recovery/sign-in', [RestrictedCustodyRecoveryController::class, 'signIn'])->middleware('throttle:10,1')->name('custody-recovery.sign-in');
Route::middleware(['auth', 'verified'])->prefix('governance/moderation')->name('governance.moderation.')->group(function () {
    Route::get('/', [GovernanceModerationController::class, 'index'])->name('index');
    Route::post('/sanctions', [GovernanceModerationController::class, 'issueSanction'])->middleware('throttle:30,1')->name('sanctions.store');
    Route::post('/sanctions/{sanction}/resolve', [GovernanceModerationController::class, 'resolveSanction'])->whereNumber('sanction')->middleware('throttle:30,1')->name('sanctions.resolve');
    Route::post('/appeals/{appeal}/decide', [GovernanceModerationController::class, 'decideAppeal'])->whereNumber('appeal')->middleware('throttle:30,1')->name('appeals.decide');
    Route::post('/sla-clocks/{slaClock}/propose-penalty', [GovernanceModerationController::class, 'proposeSlaPenalty'])->whereNumber('slaClock')->middleware('throttle:30,1')->name('sla-clocks.propose-penalty');
    Route::post('/deliveries/{delivery}/scale-log', [GovernanceModerationController::class, 'recordScaleLog'])->whereNumber('delivery')->middleware('throttle:30,1')->name('deliveries.scale-log');
    Route::post('/scale-logs/{scaleLog}/propose-penalty', [GovernanceModerationController::class, 'proposeScalePenalty'])->whereNumber('scaleLog')->middleware('throttle:30,1')->name('scale-logs.propose-penalty');
    Route::post('/penalties', [GovernanceModerationController::class, 'proposeManualPenalty'])->middleware('throttle:30,1')->name('penalties.store');
    Route::post('/penalties/{penalty}/decide', [GovernanceModerationController::class, 'decidePenalty'])->whereNumber('penalty')->middleware('throttle:30,1')->name('penalties.decide');
    Route::post('/signals/{signal}/review', [GovernanceModerationController::class, 'reviewSignal'])->whereNumber('signal')->middleware('throttle:30,1')->name('signals.review');
    Route::post('/review-disputes/{dispute}/adjudicate', [GovernanceModerationController::class, 'adjudicateReviewDispute'])->whereNumber('dispute')->middleware('throttle:30,1')->name('review-disputes.adjudicate');
    Route::post('/review-disputes/{dispute}/appeal-decision', [GovernanceModerationController::class, 'adjudicateReviewAppeal'])->whereNumber('dispute')->middleware('throttle:30,1')->name('review-disputes.appeal-decision');
    Route::post('/reviews/{review}/velocity-decision', [GovernanceModerationController::class, 'moderateVelocityReview'])->whereNumber('review')->middleware('throttle:30,1')->name('reviews.velocity-decision');
});

Route::middleware(['auth', 'verified'])->prefix('account')->name('account.enforcement.')->group(function () {
    Route::post('/enforcement-sanctions/{sanction}/appeal', [AccountEnforcementController::class, 'submitAppeal'])->whereNumber('sanction')->middleware('throttle:20,1')->name('appeal');
    Route::post('/financial-penalties/{penalty}/settle', [AccountEnforcementController::class, 'settlePenalty'])->whereNumber('penalty')->middleware('throttle:20,1')->name('settle-penalty');
});

Route::middleware(['auth', 'verified'])->prefix('custody-recovery')->name('custody-recovery.')->group(function () {
    Route::get('/', [RestrictedCustodyRecoveryController::class, 'own'])->name('own');
    Route::get('/receiving', [RestrictedCustodyRecoveryController::class, 'receiving'])->name('receiving');
    Route::get('/work/{work}', [RestrictedCustodyRecoveryController::class, 'review'])->name('review');
    Route::post('/work/{work}', [RestrictedCustodyRecoveryController::class, 'grant'])->name('grant');
    Route::post('/{grant}/handover', [RestrictedCustodyRecoveryController::class, 'acknowledge'])->name('acknowledge');
    Route::post('/{grant}/receipt', [RestrictedCustodyRecoveryController::class, 'receive'])->name('receive');
    Route::post('/handover/{recoveryGrant}/acknowledge', [HandoverRecoveryController::class, 'acknowledge'])->whereNumber('recoveryGrant')->middleware('throttle:20,1')->name('handover.acknowledge');
});

Route::get('/storage/kyc_documents/{path?}', fn () => abort(404))->where('path', '.*');
Route::middleware('auth')->get('/shop-verification-documents/{shop}/{document}', [ShopVerificationDocumentController::class, 'show'])->name('shop-verification-documents.show');

$registerSellerRoutes = function () {
    Route::get('/', function () {
        if (auth()->check() && auth()->user()->isSeller()) {
            return redirect('/dashboard');
        }

        return Inertia::render('Seller/Landing');
    })->middleware('guest');
    Route::get('/login', [AuthenticatedSessionController::class, 'createSeller'])->middleware('guest');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('guest');
    Route::get('/register', [RegisteredUserController::class, 'createSeller'])->middleware('guest');
    Route::post('/register', [RegisteredUserController::class, 'store'])->middleware('guest');
    Route::get('/pending-approval', [RegisteredUserController::class, 'pendingApproval'])->middleware('auth');
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy']);
    Route::get('/seller/login', fn () => redirect('/login'))->middleware('guest');
    Route::get('/seller/register', fn () => redirect('/register'))->middleware('guest');

    Route::middleware(['auth', 'subdomain.role:seller'])->group(function () {
        Route::get('/dashboard', [SellerDashboardController::class, 'index']);
        Route::get('/store-categories', fn () => redirect('/store-tags'));
        Route::get('/store-tags', [SellerStoreTagController::class, 'index']);
        Route::post('/store-tags', [SellerStoreTagController::class, 'store']);
        Route::put('/store-tags/{storeTag}', [SellerStoreTagController::class, 'update'])->whereNumber('storeTag');
        Route::delete('/store-tags/{storeTag}', [SellerStoreTagController::class, 'destroy'])->whereNumber('storeTag');
        Route::get('/products', [SellerProductController::class, 'index']);
        Route::get('/products/{product}/sales', [ProductSaleController::class, 'index'])->where(['product' => '[1-9][0-9]{0,17}']);
        Route::post('/products/{product}/sales', [ProductSaleController::class, 'store'])->where(['product' => '[1-9][0-9]{0,17}']);
        Route::put('/products/{product}/sales/{sale}', [ProductSaleController::class, 'update'])->where(['product' => '[1-9][0-9]{0,17}', 'sale' => '[1-9][0-9]{0,17}']);
        Route::post('/products/{product}/sales/{sale}/end', [ProductSaleController::class, 'end'])->where(['product' => '[1-9][0-9]{0,17}', 'sale' => '[1-9][0-9]{0,17}']);
        Route::post('/products', [SellerProductController::class, 'store']);
        Route::post('/products/bulk', [SellerProductController::class, 'bulk']);
        Route::post('/products/{product}/duplicate', [SellerProductController::class, 'duplicate']);
        Route::post('/products/assist-tags', [SellerTagAssistantController::class, 'assist'])->middleware('throttle:20,1');
        Route::patch('/products/{product}/stock', [SellerProductController::class, 'updateStock']);
        Route::match(['put', 'post'], '/products/{product}', [SellerProductController::class, 'update']);
        Route::delete('/products/{product}', [SellerProductController::class, 'destroy']);
        Route::get('/orders', [SellerOrderController::class, 'index']);
        Route::post('/orders/{order}/accept', [SellerOrderController::class, 'accept']);
        Route::post('/orders/{order}/accept-and-pack', [SellerOrderController::class, 'acceptAndPack']);
        Route::post('/orders/{order}/pack', [SellerOrderController::class, 'pack']);
        Route::post('/orders/{order}/ready', [SellerOrderController::class, 'readyForPickup']);
        Route::post('/orders/{order}/handover', [SellerOrderController::class, 'handover']);
        Route::post('/orders/{order}/cancel', [SellerOrderController::class, 'cancel']);
        Route::post('/orders/{order}/cancellation-requests/{cancellation}/{decision}', [OrderCancellationController::class, 'decide'])
            ->where(['order' => '[1-9][0-9]{0,17}', 'cancellation' => '[1-9][0-9]{0,17}', 'decision' => 'approve|reject'])->middleware('throttle:20,1');
        Route::post('/orders/{order}/return-receipt', [SellerOrderController::class, 'receiveReturn']);
        Route::post('/orders/batch-ready', [SellerOrderController::class, 'batchReady']);
        Route::get('/vouchers', [SellerVoucherController::class, 'index']);
        Route::post('/vouchers', [SellerVoucherController::class, 'store']);
        Route::patch('/vouchers/{voucher}/toggle', [SellerVoucherController::class, 'toggle']);
        Route::get('/vouchers/products', [SellerVoucherController::class, 'products']);
        Route::get('/vouchers/{voucher}', [SellerVoucherController::class, 'show']);
        Route::patch('/vouchers/{voucher}', [SellerVoucherController::class, 'update']);
        Route::post('/vouchers/{voucher}/actions', [SellerVoucherController::class, 'action']);
        Route::prefix('sale-events')->group(function () {
            Route::get('/', [SellerSaleEventController::class, 'index']);
            Route::get('/{event}', [SellerSaleEventController::class, 'show'])->whereNumber('event');
            Route::post('/{event}/products', [SellerSaleEventController::class, 'addProducts'])->whereNumber('event');
            Route::delete('/{event}/products/{sale}', [SellerSaleEventController::class, 'removeProduct'])->whereNumber(['event', 'sale']);
            Route::post('/{event}/vouchers', [SellerSaleEventController::class, 'addVoucher'])->whereNumber('event');
            Route::delete('/{event}/vouchers/{entry}', [SellerSaleEventController::class, 'removeVoucher'])->whereNumber(['event', 'entry']);
        });
        Route::delete('/vouchers/{voucher}', [SellerVoucherController::class, 'destroy']);
        Route::prefix('promotions')->middleware(AdvertisementResponseHeaders::class)->group(function () {
            Route::get('/performance', [SellerPromotionController::class, 'report']);
            Route::get('/', [SellerPromotionController::class, 'index']);
            Route::get('/create', [SellerPromotionController::class, 'create']);
            Route::post('/', [SellerPromotionController::class, 'store']);
            Route::post('/assist', [PromotionContentAssistantController::class, 'seller'])->middleware('throttle:12,1');
            Route::get('/artwork/{asset}', [SellerPromotionController::class, 'artwork'])->whereNumber('asset');
            Route::get('/{advertisement}', [SellerPromotionController::class, 'show'])->whereNumber('advertisement');
            Route::post('/{advertisement}/assist', [PromotionContentAssistantController::class, 'seller'])->whereNumber('advertisement')->middleware('throttle:12,1');
            Route::post('/{advertisement}/draft', [SellerPromotionController::class, 'update'])->whereNumber('advertisement');
            Route::post('/{advertisement}/actions', [SellerPromotionController::class, 'action'])->whereNumber('advertisement');
            Route::get('/{advertisement}/preview', [SellerPromotionController::class, 'preview'])->whereNumber('advertisement');
        });
        Route::get('/messages', [ChatController::class, 'sellerInbox']);
        Route::post('/messages', [ChatController::class, 'sendMessage']);
        Route::post('/chat/send', [ChatController::class, 'sendMessage']);
        Route::get('/reviews', [SellerReviewController::class, 'index']);
        Route::post('/reviews/{review}/reply', [SellerReviewController::class, 'reply'])->middleware('throttle:30,1');
        Route::post('/reviews/{review}/dispute', [SellerReviewController::class, 'dispute'])->middleware('throttle:20,1');
        Route::get('/disputes', [SellerDisputeController::class, 'index']);
        Route::get('/reports', [SellerDashboardController::class, 'reports']);
        Route::get('/settings', [SellerDashboardController::class, 'settings']);
        Route::post('/settings', [SellerDashboardController::class, 'updateSettings']);
        Route::get('/profile', [SellerDashboardController::class, 'profile']);
        Route::post('/profile', [SellerDashboardController::class, 'updateProfile']);
        Route::get('/shops', [SellerShopController::class, 'index']);
        Route::post('/shops/{shop}/resubmit', [SellerShopController::class, 'resubmit']);
        Route::post('/shops/{shop}/pickup-location', [SellerShopController::class, 'pickupLocation'])->middleware('throttle:10,1');
        Route::get('/preview', [SellerDashboardController::class, 'previewStorefront'])->name('preview');

        Route::get('/seller/dashboard', function (Request $request) {
            $qs = $request->getQueryString();

            return redirect('/dashboard'.($qs ? '?'.$qs : ''));
        });
        Route::get('/seller/orders', [SellerOrderController::class, 'index']);
    });
};

$registerCourierRoutes = function () use ($registerCodRoutes) {
    Route::get('/', function () {
        if (auth()->check() && auth()->user()->isCourier()) {
            return redirect('/deliveries');
        }

        return app(AuthenticatedSessionController::class)->createCourier();
    })->middleware('guest');
    Route::get('/login', [AuthenticatedSessionController::class, 'createCourier'])->middleware('guest');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('guest');
    Route::get('/register', [RegisteredUserController::class, 'createCourier'])->middleware('guest');
    Route::post('/register', [RegisteredUserController::class, 'store'])->middleware('guest');
    Route::get('/pending-approval', [RegisteredUserController::class, 'pendingApproval'])->middleware('auth');
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy']);
    Route::get('/courier/login', fn () => redirect('/login'))->middleware('guest');
    Route::get('/courier/register', fn () => redirect('/register'))->middleware('guest');

    Route::middleware(['auth', 'subdomain.role:courier', 'courier.approved'])->group(function () use ($registerCodRoutes) {
        $registerCodRoutes();
        Route::get('/deliveries', [CourierDeliveryController::class, 'index']);
        Route::get('/navigation', [CourierDeliveryController::class, 'navigation']);
        Route::get('/navigation/{reference}', [CourierDeliveryController::class, 'navigationStop'])->middleware('throttle:60,1');
        Route::post('/deliveries/{delivery}/claim', [CourierDeliveryController::class, 'claim']);
        Route::patch('/deliveries/{delivery}/status', [CourierDeliveryController::class, 'updateStatus']);
        Route::get('/earnings', [CourierDeliveryController::class, 'earnings']);
        Route::get('/messages', [CourierDeliveryController::class, 'messages']);
        Route::post('/messages/send', [CourierDeliveryController::class, 'sendMessage']);
        Route::post('/messages/read', [CourierDeliveryController::class, 'acknowledgeMessages']);
        Route::get('/profile', [CourierDeliveryController::class, 'profile']);
        Route::post('/company-requests', [RiderCompanyRequestController::class, 'store'])->middleware('throttle:10,1');
        Route::post('/company-requests/{companyRequest}/accept', [RiderCompanyRequestController::class, 'accept'])->middleware('throttle:10,1');
        Route::post('/company-requests/{companyRequest}/decline', [RiderCompanyRequestController::class, 'decline'])->middleware('throttle:10,1');
        Route::post('/company-requests/{companyRequest}/withdraw', [RiderCompanyRequestController::class, 'withdraw'])->middleware('throttle:10,1');
        Route::patch('/profile/account', [CourierDeliveryController::class, 'updateProfile']);
        Route::put('/profile/password', [PasswordController::class, 'update']);
        Route::post('/profile/toggle-duty', [CourierDeliveryController::class, 'toggleDuty']);
        Route::get('/dashboard', fn () => redirect('/deliveries'));
        Route::get('/courier/deliveries', fn () => redirect('/deliveries'));
        Route::get('/trips', fn () => redirect('/earnings'));
        Route::get('/courier/trips', fn () => redirect('/earnings'));
    });
};

$registerHubRoutes = function () use ($registerResourceRestrictionRoutes, $registerCodRoutes, $registerParcelRecoveryRoutes) {
    Route::get('/', function () {
        if (auth()->check() && (auth()->user()->isLogistics() || auth()->user()->isAdmin())) {
            return redirect('/dashboard');
        }

        return app(AuthenticatedSessionController::class)->createHub();
    })->middleware('guest');
    Route::get('/login', [AuthenticatedSessionController::class, 'createHub'])->middleware('guest');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('guest');
    Route::get('/register', [RegisteredUserController::class, 'createLogistics'])->middleware('guest');
    Route::post('/register', [RegisteredUserController::class, 'store'])->middleware('guest');
    Route::get('/pending-approval', [RegisteredUserController::class, 'pendingApproval'])->middleware('auth');
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy']);
    Route::get('/hub/login', fn () => redirect('/login'))->middleware('guest');
    Route::get('/hub/register', fn () => redirect('/register'))->middleware('guest');

    Route::middleware(['auth', 'subdomain.role:logistics'])->group(function () use ($registerResourceRestrictionRoutes, $registerCodRoutes, $registerParcelRecoveryRoutes) {
        $registerParcelRecoveryRoutes();
        $registerCodRoutes();
        $registerResourceRestrictionRoutes();
        Route::get('/dashboard', [LogisticsHubWorkstationController::class, 'dashboard']);
        Route::get('/network', [LogisticsHubWorkstationController::class, 'network']);
        Route::get('/company-setup', [CompanySetupController::class, 'index']);
        Route::post('/company-setup/{company}/hubs', [CompanySetupController::class, 'hub'])->middleware('throttle:10,1');
        Route::post('/company-setup/{company}/staff', [CompanySetupController::class, 'staff'])->middleware('throttle:10,1');
        Route::post('/company-setup/{company}/tariff', [CompanySetupController::class, 'tariff'])->middleware('throttle:10,1');
        Route::post('/company-setup/{company}/staff/{staff}/temporary-password', [CompanySetupController::class, 'temporaryPassword'])->middleware('throttle:5,1');
        Route::post('/company-setup/{company}/hubs/{hub}/coverage', [CompanySetupController::class, 'coverage'])->middleware('throttle:10,1');
        Route::post('/company-setup/{company}/hubs/{hub}/location', [CompanySetupController::class, 'location'])->middleware('throttle:10,1');
        Route::put('/rider-request-intake', [RiderCompanyIntakeController::class, 'update'])->middleware('throttle:10,1');
        Route::post('/rider-invitations', [RiderCompanyOfferController::class, 'invite'])->middleware('throttle:10,1');
        Route::post('/rider-company-requests/{companyRequest}/offers', [RiderCompanyOfferController::class, 'store'])->middleware('throttle:10,1');
        Route::post('/rider-company-requests/{companyRequest}/reject', [RiderCompanyOfferController::class, 'reject'])->middleware('throttle:10,1');
        Route::post('/rider-company-requests/{companyRequest}/cancel', [RiderCompanyOfferController::class, 'cancel'])->middleware('throttle:10,1');
        Route::get('/fleet', [LogisticsHubWorkstationController::class, 'fleet']);
        Route::post('/fleet', [LogisticsHubWorkstationController::class, 'storeFleet'])->middleware('throttle:20,1');
        Route::put('/fleet/{vehicle}', [LogisticsHubWorkstationController::class, 'updateFleet'])->middleware('throttle:20,1');
        Route::get('/manifests', [LogisticsManifestController::class, 'index']);
        Route::get('/mother-bags', [MotherBagController::class, 'index']);
        Route::post('/mother-bags', [MotherBagController::class, 'store'])->middleware('throttle:30,1');
        Route::post('/mother-bags/pack', [MotherBagController::class, 'pack'])->middleware('throttle:60,1');
        Route::post('/mother-bags/{bag}/dispatch', [MotherBagController::class, 'dispatch'])->whereUuid('bag')->middleware('throttle:30,1');
        Route::post('/mother-bags/{bag}/{action}', [MotherBagController::class, 'command'])->whereUuid('bag')->where('action', 'add|remove|seal|reopen|load|unload|open')->middleware('throttle:60,1');
        Route::get('/manifests/{manifest}', [LogisticsManifestController::class, 'show'])->whereNumber('manifest');
        Route::post('/manifests', [LogisticsManifestController::class, 'store']);
        Route::post('/manifests/trips', [LogisticsManifestController::class, 'storeTrip'])->middleware('throttle:30,1');
        Route::post('/manifests/trips/{trip}/return-sacks', [LogisticsManifestController::class, 'packReturnSack'])->whereNumber('trip')->middleware('throttle:60,1');
        Route::post('/manifests/trips/{trip}/return-sacks/{bag}/{bagAction}', [LogisticsManifestController::class, 'returnSackCommand'])->whereNumber('trip')->whereUuid('bag')->whereIn('bagAction', ['seal', 'reopen', 'remove', 'open'])->middleware('throttle:60,1');
        Route::post('/manifests/trips/{trip}/{action}', [LogisticsManifestController::class, 'tripCommand'])->whereNumber('trip')->whereIn('action', ['dispatch', 'cancel', 'close'])->middleware('throttle:30,1');
        Route::post('/manifests/{manifest}/transport-arrival', [LogisticsManifestController::class, 'transportArrival'])->whereNumber('manifest')->middleware('throttle:30,1');
        Route::post('/manifests/{manifest}/whole-transport-loss', [LogisticsManifestController::class, 'wholeTransportLoss'])->whereNumber('manifest')->middleware('throttle:30,1');
        Route::get('/manifests/{manifest}/whole-transport-loss/proof', [LogisticsManifestController::class, 'wholeTransportLossProof'])->whereNumber('manifest')->middleware('throttle:60,1');
        Route::post('/manifests/{manifest}/{action}', [LogisticsManifestController::class, 'command'])
            ->whereNumber('manifest')->where('action', 'load|remove|seal|reopen|dispatch|receive|close|close-recovery|report-discrepancy|correct-discrepancy|resolve-discrepancy');
        Route::get('/deliveries', [LogisticsHubWorkstationController::class, 'deliveries']);
        Route::get('/delivery-recovery', [DeliveryRecoveryController::class, 'index']);
        Route::post('/delivery-recovery/{delivery}/retry', [DeliveryRecoveryController::class, 'approve']);
        Route::get('/delivery-attempts/{attempt}/proof', [DeliveryRecoveryController::class, 'proof']);
        Route::get('/counter', [LogisticsHubWorkstationController::class, 'counter']);
        Route::post('/counter/hours', [LogisticsHubWorkstationController::class, 'pickupHours']);
        Route::post('/switch-hub', [LogisticsHubWorkstationController::class, 'switchHub']);
        Route::post('/placements', [LogisticsHubWorkstationController::class, 'placeResource']);
        Route::get('/team', [HubTeamController::class, 'index']);
        Route::post('/team/staff', [HubTeamController::class, 'store'])->middleware('throttle:10,1');
        Route::patch('/handlers/{handler}/job-role', [LogisticsHubWorkstationController::class, 'updateHandlerJobRole'])->whereNumber('handler');
        Route::get('/scan', [LogisticsHubWorkstationController::class, 'scanStation'])->name('logistics.scan.station');
        Route::post('/scan', [LogisticsHubWorkstationController::class, 'scanIntake']);
        Route::post('/scan/batch', [LogisticsHubWorkstationController::class, 'scanBatch'])->middleware('throttle:120,1');
        Route::post('/scan/fast-dispatch', [LogisticsHubWorkstationController::class, 'fastDispatch']);
        Route::get('/corridor-staging', [LogisticsHubWorkstationController::class, 'corridorStaging']);
        Route::get('/command-sheet', [LogisticsHubWorkstationController::class, 'commandSheet'])->name('logistics.command-sheet');
        Route::post('/sort', [LogisticsHubWorkstationController::class, 'sortBarangay']);
        Route::post('/deliveries/{delivery}/assign-rider', [LogisticsHubWorkstationController::class, 'assignRider']);
        Route::post('/deliveries/{delivery}/reassign-rider', [SlaMonitoringController::class, 'reassignRider'])->whereNumber('delivery')->middleware('throttle:30,1');
        Route::post('/pickup-pauses', [SlaMonitoringController::class, 'storePickupPause'])->middleware('throttle:20,1');
        Route::post('/pickup-pauses/{pause}/resume', [SlaMonitoringController::class, 'resumePickupPause'])->whereNumber('pause')->middleware('throttle:20,1');
        Route::get('/monitoring', fn () => redirect('/governance/monitoring'));
        Route::post('/release', [LogisticsHubWorkstationController::class, 'releasePickup']);
        Route::get('/hub', fn () => redirect('/dashboard'));
    });
};

$registerAdminRoutes = function () use ($registerResourceRestrictionRoutes, $registerCodRoutes) {
    Route::get('/', function () {
        if (auth()->check() && auth()->user()->isAdmin()) {
            return redirect('/dashboard');
        }

        return app(AuthenticatedSessionController::class)->createAdmin();
    })->middleware('guest');
    Route::get('/login', [AuthenticatedSessionController::class, 'createAdmin'])->middleware('guest');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('guest');
    Route::get('/admin/login', fn () => redirect('/login'))->middleware('guest');

    Route::middleware(['auth', 'subdomain.role:admin'])->group(function () use ($registerResourceRestrictionRoutes, $registerCodRoutes) {
        $registerCodRoutes();
        $registerResourceRestrictionRoutes();
        Route::get('/dashboard', [AdminDashboardController::class, 'index']);
        Route::get('/users', [AdminDashboardController::class, 'users']);
        Route::get('/account-reviews', [AccountReviewController::class, 'index']);
        Route::get('/account-reviews/{reviewRequest}', [AccountReviewController::class, 'show'])->where('reviewRequest', '[1-9][0-9]{0,17}');
        Route::post('/account-reviews/{reviewRequest}/decision', [AccountReviewController::class, 'decide'])->where('reviewRequest', '[1-9][0-9]{0,17}')->middleware('throttle:20,1');
        Route::get('/users/{userId}/context', [GovernanceHistoryController::class, 'account'])->whereNumber('userId');
        Route::get('/users/{user}/closure', [AccountClosureController::class, 'show'])->whereNumber('user');
        Route::post('/users/{user}/closure', [AccountClosureController::class, 'store'])->whereNumber('user');
        Route::get('/identity-corrections', [IdentityCorrectionController::class, 'index']);
        Route::get('/users/{user}/identity-corrections', [IdentityCorrectionController::class, 'show']);
        Route::post('/users/{user}/identity-corrections', [IdentityCorrectionController::class, 'store']);
        Route::post('/identity-corrections/{correction}/decision', [IdentityCorrectionController::class, 'decide']);
        Route::get('/users/{user}/activity', [AccountRestrictionController::class, 'show']);
        Route::post('/users/{user}/activity', [AccountRestrictionController::class, 'store']);
        Route::get('/shops', [AdminShopReviewController::class, 'index']);
        Route::post('/shops/bulk', [AdminShopReviewController::class, 'bulk']);
        Route::post('/shops/{shop}/approve', [AdminShopReviewController::class, 'approve']);
        Route::post('/shops/{shop}/reject', [AdminShopReviewController::class, 'reject']);
        Route::get('/kyc', [AdminKycController::class, 'index']);
        Route::post('/kyc/bulk', [AdminKycController::class, 'bulk']);
        Route::post('/kyc/{user}/approve', [AdminKycController::class, 'approve']);
        Route::post('/kyc/{user}/reject', [AdminKycController::class, 'reject']);
        Route::get('/products', [AdminDashboardController::class, 'products']);
        Route::get('/vouchers', [VoucherCampaignController::class, 'index']);
        Route::post('/vouchers', [VoucherCampaignController::class, 'store']);
        Route::get('/vouchers/{voucher}', [VoucherCampaignController::class, 'show']);
        Route::patch('/vouchers/{voucher}', [VoucherCampaignController::class, 'update']);
        Route::post('/vouchers/{voucher}/actions', [VoucherCampaignController::class, 'action']);
        Route::prefix('sale-events')->group(function () {
            Route::get('/', [AdminSaleEventController::class, 'index']);
            Route::get('/create', [AdminSaleEventController::class, 'create']);
            Route::post('/', [AdminSaleEventController::class, 'store']);
            Route::get('/{event}', [AdminSaleEventController::class, 'show'])->whereNumber('event');
            Route::post('/{event}', [AdminSaleEventController::class, 'update'])->whereNumber('event');
            Route::post('/{event}/end', [AdminSaleEventController::class, 'end'])->whereNumber('event');
            Route::post('/{event}/vouchers', [AdminSaleEventController::class, 'addVoucher'])->whereNumber('event');
            Route::delete('/{event}/vouchers/{entry}', [AdminSaleEventController::class, 'removeVoucher'])->whereNumber(['event', 'entry']);
            Route::delete('/{event}/products/{sale}', [AdminSaleEventController::class, 'removeProduct'])->whereNumber(['event', 'sale']);
        });
        Route::prefix('advertisements')->middleware(AdvertisementResponseHeaders::class)->group(function () {
            Route::get('/performance', [AdminAdvertisementController::class, 'report']);
            Route::get('/', [AdminAdvertisementController::class, 'index']);
            Route::get('/create', [AdminAdvertisementController::class, 'create']);
            Route::post('/', [AdminAdvertisementController::class, 'store']);
            Route::post('/import', [AdminAdvertisementController::class, 'import']);
            Route::get('/artwork/{asset}', [AdminAdvertisementController::class, 'artwork'])->whereNumber('asset');
            Route::get('/{advertisement}', [AdminAdvertisementController::class, 'show'])->whereNumber('advertisement');
            Route::post('/{advertisement}/draft', [AdminAdvertisementController::class, 'update'])->whereNumber('advertisement');
            Route::post('/{advertisement}/actions', [AdminAdvertisementController::class, 'action'])->whereNumber('advertisement');
            Route::post('/{advertisement}/review', [AdminAdvertisementController::class, 'review'])->whereNumber('advertisement');
            Route::get('/{advertisement}/preview', [AdminAdvertisementController::class, 'preview'])->whereNumber('advertisement');
        });
        Route::post('/products/moderation/bulk', [ProductModerationController::class, 'bulk']);
        Route::get('/products/{product}/moderation', [ProductModerationController::class, 'show']);
        Route::post('/products/{product}/moderation', [ProductModerationController::class, 'store']);
        Route::get('/logistics', [LogisticsHubController::class, 'index']);
        Route::get('/monitoring', fn () => redirect('/governance/monitoring'));
        Route::get('/admin/dashboard', fn () => redirect('/dashboard'));
    });
};

$registerBuyerDomainRoutes = function () {
    Route::get('/sitemap.xml', [SitemapController::class, 'index']);
    Route::get('/login', [AuthenticatedSessionController::class, 'create'])->middleware('guest');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('guest');
    Route::get('/register', [RegisteredUserController::class, 'create'])->middleware('guest');
    Route::post('/register', [RegisteredUserController::class, 'store'])->middleware('guest');
};

foreach ($baseDomains as $domain) {
    Route::domain("seller.{$domain}")->group($registerSellerRoutes);
    Route::domain("courier.{$domain}")->group($registerCourierRoutes);
    Route::domain("hub.{$domain}")->group($registerHubRoutes);
    Route::domain("admin.{$domain}")->group($registerAdminRoutes);
    Route::domain($domain)->group($registerBuyerDomainRoutes);
}

Route::get('/seller', function () {
    if (auth()->check() && auth()->user()->isSeller()) {
        return redirect()->route('seller.dashboard');
    }

    return Inertia::render('Seller/Landing');
})->middleware('guest')->name('seller.landing');

Route::get('/courier', function () {
    if (auth()->check() && auth()->user()->isCourier()) {
        return redirect()->route('courier.deliveries');
    }

    return app(AuthenticatedSessionController::class)->createCourier();
})->middleware('guest')->name('courier.landing');

Route::get('/logistics', function () {
    if (auth()->check() && (auth()->user()->isLogistics() || auth()->user()->isAdmin())) {
        return redirect()->route('hub.index');
    }

    return redirect()->route('logistics.register');
})->middleware('guest')->name('logistics.landing');

Route::get('/admin', function () {
    if (auth()->check() && auth()->user()->isAdmin()) {
        return redirect()->route('admin.dashboard');
    }

    return app(AuthenticatedSessionController::class)->createAdmin();
})->middleware('guest')->name('admin.landing');

/*
|--------------------------------------------------------------------------
| Live Public Buyer Marketplace (Root /) & SEO Discovery
|--------------------------------------------------------------------------
*/
Route::get('/sitemap.xml', [SitemapController::class, 'index'])->name('sitemap');
Route::get('/', [BuyerHomeController::class, 'index'])->middleware(AdvertisementResponseHeaders::class)->name('marketplace');
Route::get('/marketplace', [BuyerHomeController::class, 'index'])->middleware(AdvertisementResponseHeaders::class);
Route::get('/top-products', [BuyerHomeController::class, 'topProducts'])->middleware(AdvertisementResponseHeaders::class)->name('top-products');
Route::get('/campaign/{event}', [BuyerCampaignController::class, 'show'])->middleware(AdvertisementResponseHeaders::class)->name('buyer.campaign.show');
Route::middleware('auth')->group(function () {
    Route::post('/campaign/vouchers/{entry}/claim', [BuyerCampaignController::class, 'claim'])->whereNumber('entry')->middleware('throttle:60,1')->name('buyer.campaign.claim');
    Route::post('/campaign/{event}/claim-all', [BuyerCampaignController::class, 'claimAll'])->whereNumber('event')->middleware('throttle:20,1')->name('buyer.campaign.claim-all');
});
Route::middleware(AdvertisementResponseHeaders::class)->group(function () {
    Route::get('/advertisement-artwork/{token}', [BuyerAdvertisementController::class, 'artwork'])->whereUuid('token')->name('advertisements.artwork');
    Route::post('/advertisement-events', [BuyerAdvertisementController::class, 'event'])->middleware('throttle:advertisement-events')->name('advertisements.events');
    Route::get('/advertisement/{slug}', [BuyerAdvertisementController::class, 'visit'])->name('advertisements.visit');
    Route::get('/promotions/{slug}', [BuyerAdvertisementController::class, 'show'])->name('promotions.show');
});

/*
|--------------------------------------------------------------------------
| Universal Parcel Tracking Routes (Public & Role-Aware Operations)
|--------------------------------------------------------------------------
*/
Route::get('/track/{tracking_number?}', [PublicTrackingController::class, 'show'])->middleware('throttle:public-tracking')->name('track.show');

Route::middleware('auth')->prefix('buyer-return-recoveries')->group(function () {
    Route::get('/{recovery}', [BuyerReturnRecoveryController::class, 'show'])->whereNumber('recovery');
    Route::post('/{recovery}/{action}', [BuyerReturnRecoveryController::class, 'command'])->whereNumber('recovery')
        ->whereIn('action', ['authorize', 'withdraw', 'intake'])->middleware('throttle:30,1');
});
Route::middleware('auth')->prefix('buyer-returns')->name('buyer-returns.')->group(function () {
    Route::get('/', [BuyerReturnController::class, 'index'])->name('index');
    Route::get('/orders/{order}/create', [BuyerReturnController::class, 'create'])->where('order', '[1-9][0-9]{0,17}')->name('create');
    Route::post('/orders/{order}', [BuyerReturnController::class, 'store'])->where('order', '[1-9][0-9]{0,17}')->middleware('throttle:20,1')->name('store');
    Route::get('/{case}', [BuyerReturnController::class, 'show'])->where('case', '[1-9][0-9]{0,17}')->name('show');
    Route::post('/{case}/actions', [BuyerReturnController::class, 'action'])->where('case', '[1-9][0-9]{0,17}')->middleware('throttle:30,1')->name('action');
    Route::post('/{case}/custody', [BuyerReturnCustodyController::class, 'store'])->where('case', '[1-9][0-9]{0,17}')->middleware('throttle:30,1')->name('custody');
    Route::post('/{case}/money', [BuyerReturnMoneyController::class, 'store'])->where('case', '[1-9][0-9]{0,17}')->middleware('throttle:30,1')->name('money');
    Route::post('/{case}/wallet-funding-credits', [WalletRefundCreditController::class, 'store'])->where('case', '[1-9][0-9]{0,17}')->middleware('throttle:20,1');
    Route::post('/{case}/wallet-funding-credits/{funding}/review', [WalletRefundCreditController::class, 'review'])->where(['case' => '[1-9][0-9]{0,17}', 'funding' => '[1-9][0-9]{0,17}'])->middleware('throttle:30,1');
    Route::get('/{case}/money/{event}/proof', [BuyerReturnMoneyController::class, 'proof'])->where(['case' => '[1-9][0-9]{0,17}', 'event' => '[1-9][0-9]{0,17}'])->name('money-proof');
    Route::get('/{case}/evidence/{evidence}', [BuyerReturnController::class, 'evidence'])->where(['case' => '[1-9][0-9]{0,17}', 'evidence' => '[1-9][0-9]{0,17}'])->name('evidence');
});
Route::middleware('auth')->prefix('return-liabilities')->name('return-liabilities.')->group(function () {
    Route::get('/', [BuyerReturnLiabilityController::class, 'index'])->name('index');
    Route::get('/{case}', [BuyerReturnLiabilityController::class, 'show'])->where('case', '[1-9][0-9]{0,17}')->name('show');
});
Route::middleware('auth')->prefix('loss-found')->group(function () {
    Route::get('/{plan}', [ShipmentLossIntakeController::class, 'show'])->where('plan', '[1-9][0-9]{0,17}');
    Route::post('/{plan}', [ShipmentLossIntakeController::class, 'store'])->where('plan', '[1-9][0-9]{0,17}')->middleware('throttle:30,1');
    Route::post('/{plan}/release', [ShipmentLossIntakeController::class, 'release'])->where('plan', '[1-9][0-9]{0,17}')->middleware('throttle:30,1');
    Route::get('/{plan}/proof', [ShipmentLossIntakeController::class, 'proof'])->where('plan', '[1-9][0-9]{0,17}');
});

Route::middleware('auth')->prefix('shipment-finances')->name('shipment-finances.')->group(function () {
    Route::get('/missing/{observation}/review', [ShipmentLossController::class, 'review'])->where('observation', '[1-9][0-9]{0,17}')->name('loss-review');
    Route::post('/missing/{observation}/preview', [ShipmentLossController::class, 'preview'])->where('observation', '[1-9][0-9]{0,17}')->middleware('throttle:20,1')->name('loss-preview');
    Route::post('/missing/{observation}/approve', [ShipmentLossController::class, 'approve'])->where('observation', '[1-9][0-9]{0,17}')->middleware('throttle:20,1')->name('loss-approve');
    Route::get('/orders/{order}/review', [ShipmentFinancialController::class, 'review'])->where('order', '[1-9][0-9]{0,17}')->name('review');
    Route::post('/orders/{order}/preview', [ShipmentFinancialController::class, 'preview'])->where('order', '[1-9][0-9]{0,17}')->middleware('throttle:20,1')->name('preview');
    Route::post('/orders/{order}/approve', [ShipmentFinancialController::class, 'approve'])->where('order', '[1-9][0-9]{0,17}')->middleware('throttle:20,1')->name('approve');
    Route::get('/{plan}', [ShipmentFinancialController::class, 'show'])->where('plan', '[1-9][0-9]{0,17}')->name('show');
    Route::post('/{plan}/actions', [ShipmentFinancialController::class, 'action'])->where('plan', '[1-9][0-9]{0,17}')->middleware('throttle:30,1')->name('action');
    Route::post('/{plan}/wallet-funding-credits', [ShipmentLossController::class, 'requestCredits'])->where('plan', '[1-9][0-9]{0,17}')->middleware('throttle:20,1')->name('loss-credit-request');
    Route::post('/{plan}/wallet-funding-credits/{funding}/review', [ShipmentLossController::class, 'reviewCredits'])->where(['plan' => '[1-9][0-9]{0,17}', 'funding' => '[1-9][0-9]{0,17}'])->middleware('throttle:20,1')->name('loss-credit-review');
    Route::get('/{plan}/disposition/proof', [ShipmentLossController::class, 'dispositionProof'])->where('plan', '[1-9][0-9]{0,17}')->name('loss-disposition-proof');
    Route::get('/{plan}/finding/proof', [ShipmentLossController::class, 'findingProof'])->where('plan', '[1-9][0-9]{0,17}')->name('loss-finding-proof');
    Route::get('/{plan}/reconciliation/{reconciliation}/proof', [ShipmentLossController::class, 'reconciliationProof'])
        ->where(['plan' => '[1-9][0-9]{0,17}', 'reconciliation' => '[1-9][0-9]{0,17}'])
        ->name('loss-reconciliation-proof');
    Route::get('/{plan}/proof', [ShipmentFinancialController::class, 'proof'])->where('plan', '[1-9][0-9]{0,17}')->name('proof');
    Route::get('/{plan}/events/{event}/proof', [ShipmentFinancialController::class, 'eventProof'])->where(['plan' => '[1-9][0-9]{0,17}', 'event' => '[1-9][0-9]{0,17}'])->name('event-proof');
});

/*
|--------------------------------------------------------------------------
| Buyer E-Commerce Ecosystem Routes (/buyer)
|--------------------------------------------------------------------------
*/
Route::prefix('buyer')->name('buyer.')->group(function () {
    Route::get('/', [BuyerHomeController::class, 'index'])->name('index');
    Route::get('/home', fn () => redirect()->route('marketplace'));
    Route::get('/top-products', [BuyerHomeController::class, 'topProducts'])->name('top-products');
    Route::get('/search', [BuyerProductController::class, 'search'])->name('search');
    Route::get('/catalog', [BuyerProductController::class, 'search'])->name('catalog');
    Route::get('/product/{slug}', [BuyerProductController::class, 'show'])->name('products.show');
    Route::get('/cart', [CartController::class, 'index'])->middleware('buyer.approved:optional')->name('cart');

    Route::middleware('auth')->group(function () {
        Route::get('/profile', [BuyerProfileController::class, 'index'])->middleware('buyer.approved:account')->name('profile');
        Route::post('/profile', [BuyerProfileController::class, 'update'])->middleware('buyer.approved:account')->name('profile.update');
        Route::middleware('buyer.approved')->group(function () {
            Route::get('/saved-products', [SavedProductController::class, 'index'])->name('saved-products.index');
            Route::get('/followed-shops', [ShopFollowController::class, 'index'])->name('followed-shops.index');
            Route::post('/followed-shops/{shop}', [ShopFollowController::class, 'store'])->whereNumber('shop')->name('followed-shops.store');
            Route::delete('/followed-shops/{shop}', [ShopFollowController::class, 'destroy'])->whereNumber('shop')->name('followed-shops.destroy');
            Route::get('/orders/{order}/buy-again', [BuyAgainController::class, 'show'])->whereNumber('order')->name('orders.buy-again');
            Route::post('/orders/{order}/buy-again', [BuyAgainController::class, 'store'])->whereNumber('order')->name('orders.buy-again.store');
            Route::post('/saved-products/{product}', [SavedProductController::class, 'store'])->whereNumber('product')->name('saved-products.store');
            Route::delete('/saved-products/{product}', [SavedProductController::class, 'destroy'])->whereNumber('product')->name('saved-products.destroy');
            Route::post('/addresses', [BuyerProfileController::class, 'storeAddress'])->name('addresses.store');
            Route::get('/address-locations', [BuyerProfileController::class, 'addressLocations'])->name('addresses.locations');
            Route::get('/addresses/{address}/edit', [BuyerProfileController::class, 'editAddress'])->where('address', '[1-9][0-9]{0,17}')->name('addresses.edit');
            Route::patch('/addresses/{address}', [BuyerProfileController::class, 'updateAddress'])->where('address', '[1-9][0-9]{0,17}')->name('addresses.update');
            Route::post('/addresses/{address}/default', [BuyerProfileController::class, 'setDefaultAddress'])->where('address', '[1-9][0-9]{0,17}')->name('addresses.default');
            Route::delete('/addresses/{address}', [BuyerProfileController::class, 'destroyAddress'])->where('address', '[1-9][0-9]{0,17}')->name('addresses.destroy');
            Route::get('/messages', [ChatController::class, 'buyerInbox'])->name('messages');
            Route::get('/disputes', [BuyerDisputeController::class, 'index'])->name('disputes.index');
            Route::get('/checkout', [CheckoutController::class, 'index'])->name('checkout');
            Route::post('/reviews', [BuyerReviewController::class, 'store'])->middleware('throttle:30,1')->name('reviews.store');
            Route::patch('/reviews/{review}', [BuyerReviewController::class, 'update'])->whereNumber('review')->middleware('throttle:30,1')->name('reviews.update');
            Route::post('/reviews/{review}/appeal', [BuyerDeliveryFeedbackController::class, 'appealReview'])->whereNumber('review')->middleware('throttle:20,1')->name('reviews.appeal');
            Route::post('/deliveries/{delivery}/feedback', [BuyerDeliveryFeedbackController::class, 'store'])->whereNumber('delivery')->middleware('throttle:20,1')->name('deliveries.feedback');
            Route::post('/safety-checkins/{signal}', [BuyerDeliveryFeedbackController::class, 'submitSafetyCheckin'])->whereNumber('signal')->middleware('throttle:20,1')->name('safety-checkins.submit');
            Route::post('/vouchers/apply', [VoucherController::class, 'apply'])->name('vouchers.apply');
            Route::post('/vouchers/choices', [VoucherController::class, 'choices'])->middleware('throttle:60,1')->name('vouchers.choices');
            Route::post('/vouchers/best', [VoucherController::class, 'best'])->middleware('throttle:30,1')->name('vouchers.best');
            Route::post('/saved-vouchers/{revision}', [VoucherController::class, 'store'])->whereNumber('revision')->name('vouchers.save');
            Route::delete('/saved-vouchers/{saved}', [VoucherController::class, 'destroy'])->whereNumber('saved')->name('vouchers.remove');
            Route::post('/support/assistant', [CustomerServiceAssistantController::class, 'respond'])
                ->middleware('throttle:20,1')
                ->name('support.assistant');
        });
        Route::post('/kyc/upload', [CheckoutController::class, 'uploadKycDocument'])->name('kyc.upload');
        Route::get('/orders', [OrderHistoryController::class, 'index'])->name('orders.index');
        Route::get('/orders/{order}', [OrderHistoryController::class, 'show'])->name('orders.show');
        Route::post('/orders/{order}/confirm', [OrderHistoryController::class, 'confirmReceived'])->name('orders.confirm');
        Route::post('/orders/{order}/cancel', [OrderHistoryController::class, 'cancel'])->whereNumber('order')->middleware('buyer.approved')->name('orders.cancel');
        Route::post('/orders/{order}/cancellation-requests', [OrderCancellationController::class, 'store'])
            ->where('order', '[1-9][0-9]{0,17}')->middleware(['buyer.approved', 'throttle:20,1'])->name('orders.cancellation-request');
        Route::post('/orders/{order}/pickup-code', [PickupClaimController::class, 'issue'])->middleware('throttle:10,1')->name('orders.pickup-code');
        Route::patch('/order-notices/{notification}/read', [OrderHistoryController::class, 'readNotice'])->name('orders.notice-read');
    });
});

Route::middleware('auth')->group(function () {
    Route::get('/delivery-earnings', [LogisticsEarningsController::class, 'index'])->name('delivery-earnings.index');
    Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::get('/notifications/preview', [NotificationController::class, 'preview'])->name('notifications.preview');
    Route::patch('/notifications/read-displayed', [NotificationController::class, 'readDisplayed'])->name('notifications.read-displayed');
    Route::patch('/notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.read-all');
    Route::patch('/notifications/{notification}/read', [NotificationController::class, 'read'])->whereUuid('notification')->name('notifications.read');
    Route::get('/governance-history', [GovernanceHistoryController::class, 'index'])->name('governance-history.index');
    Route::get('/governance-history/{source}/{decisionId}', [GovernanceHistoryController::class, 'show'])->whereNumber('decisionId')->name('governance-history.show');
});

// Backward-compatible Public Marketplace / Catalog routes
Route::get('/products', [BuyerProductController::class, 'search'])->name('products.index');
Route::get('/catalog', [BuyerProductController::class, 'search'])->name('catalog.index');
Route::get('/product/{slug}', [BuyerProductController::class, 'show'])->name('products.show');
Route::get('/shop/{slug}/categories/{storeCategory}', fn (string $slug) => redirect()->route('shop.show', $slug))->whereNumber('storeCategory')->name('shop.categories.show');
Route::get('/shop/{slug}', [MarketplaceController::class, 'shop'])->name('shop.show');
Route::post('/shop/{slug}/update-branding', [MarketplaceController::class, 'updateBranding'])->middleware(['auth', 'role:seller'])->name('shop.updateBranding');

// Cart (Accessible to guests and logged in users)
Route::middleware('buyer.approved:optional')->group(function () {
    Route::get('/cart', [CartController::class, 'index'])->name('cart.index');
    Route::post('/cart', [CartController::class, 'store'])->name('cart.store');
    Route::patch('/cart/{cartItem}', [CartController::class, 'update'])->name('cart.update');
    Route::delete('/cart/{cartItem}', [CartController::class, 'destroy'])->name('cart.destroy');
});

/*
|--------------------------------------------------------------------------
| Authenticated Shared & Live Chat Routes
|--------------------------------------------------------------------------
*/
Route::middleware('auth')->group(function () {
    // Universal Dashboard Redirector
    Route::get('/dashboard', function () {
        $user = auth()->user();
        if (! $user) {
            return redirect()->route('login');
        }

        return redirect()->intended(match ($user->role) {
            'admin' => route('admin.dashboard'),
            'seller' => route('seller.dashboard'),
            'courier' => route('courier.deliveries'),
            'logistics' => route('hub.index'),
            default => route('buyer.index'),
        });
    })->middleware('account.approved')->name('dashboard');

    // Profile Settings
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    // Buyer Checkout & Orders
    Route::get('/checkout', [CheckoutController::class, 'index'])->middleware('buyer.approved')->name('checkout.index');
    Route::post('/checkout', [CheckoutController::class, 'store'])->middleware('buyer.approved')->name('checkout.store');
    Route::post('/checkout/kyc/upload', [CheckoutController::class, 'uploadKycDocument'])->name('checkout.kyc.upload');
    Route::get('/my-orders', [OrderHistoryController::class, 'index'])->name('orders.index');
    Route::get('/my-orders/{order}', [OrderHistoryController::class, 'show'])->name('orders.show');

    // Live Chat / Messaging Endpoints
    Route::get('/messages', [ChatController::class, 'buyerInbox'])->middleware('buyer.approved')->name('messages');
    Route::post('/messages', [ChatController::class, 'sendMessage'])->name('messages.send');
    Route::get('/chat/messages/{receiverId}', [ChatController::class, 'getMessages'])->where('receiverId', '[1-9][0-9]{0,17}')->name('chat.messages');
    Route::get('/chat/attachments/{message}', [ChatController::class, 'attachment'])->where('message', '[1-9][0-9]{0,17}')->name('chat.attachment');
    Route::post('/chat/send', [ChatController::class, 'sendMessage'])->name('chat.send');
});

/*
|--------------------------------------------------------------------------
| Seller Portal Routes
|--------------------------------------------------------------------------
*/
Route::middleware(['auth', 'role:seller'])->get('/store-categories', fn () => redirect()->route('seller.store-tags.index'));
Route::middleware(['auth', 'role:seller'])->prefix('seller')->name('seller.')->group(function () {
    Route::get('/dashboard', [SellerDashboardController::class, 'index'])->name('dashboard');
    Route::get('/store-categories', fn () => redirect()->route('seller.store-tags.index'))->name('store-categories.index');
    Route::get('/store-tags', [SellerStoreTagController::class, 'index'])->name('store-tags.index');
    Route::post('/store-tags', [SellerStoreTagController::class, 'store'])->name('store-tags.store');
    Route::put('/store-tags/{storeTag}', [SellerStoreTagController::class, 'update'])->whereNumber('storeTag')->name('store-tags.update');
    Route::delete('/store-tags/{storeTag}', [SellerStoreTagController::class, 'destroy'])->whereNumber('storeTag')->name('store-tags.destroy');
    Route::get('/products', [SellerProductController::class, 'index'])->name('products.index');
    Route::get('/products/{product}/sales', [ProductSaleController::class, 'index'])->where(['product' => '[1-9][0-9]{0,17}', 'sale' => '[1-9][0-9]{0,17}'])->name('products.sales.index');
    Route::post('/products/{product}/sales', [ProductSaleController::class, 'store'])->where(['product' => '[1-9][0-9]{0,17}', 'sale' => '[1-9][0-9]{0,17}'])->name('products.sales.store');
    Route::put('/products/{product}/sales/{sale}', [ProductSaleController::class, 'update'])->where(['product' => '[1-9][0-9]{0,17}', 'sale' => '[1-9][0-9]{0,17}'])->name('products.sales.update');
    Route::post('/products/{product}/sales/{sale}/end', [ProductSaleController::class, 'end'])->where(['product' => '[1-9][0-9]{0,17}', 'sale' => '[1-9][0-9]{0,17}'])->name('products.sales.end');
    Route::post('/products', [SellerProductController::class, 'store'])->name('products.store');
    Route::post('/products/bulk', [SellerProductController::class, 'bulk'])->name('products.bulk');
    Route::post('/products/{product}/duplicate', [SellerProductController::class, 'duplicate'])->name('products.duplicate');
    Route::post('/products/assist-description', [SellerAiAssistantController::class, 'generateDescription'])
        ->middleware('throttle:20,1')
        ->name('products.assist-description');
    Route::post('/products/assist-tags', [SellerTagAssistantController::class, 'assist'])
        ->middleware('throttle:20,1')
        ->name('products.assist-tags');
    Route::patch('/products/{product}/stock', [SellerProductController::class, 'updateStock'])->name('products.stock.update');
    Route::match(['put', 'post'], '/products/{product}', [SellerProductController::class, 'update'])->name('products.update');
    Route::delete('/products/{product}', [SellerProductController::class, 'destroy'])->name('products.destroy');
    Route::get('/orders', [SellerOrderController::class, 'index'])->name('orders.index');
    Route::post('/orders/{order}/accept', [SellerOrderController::class, 'accept'])->name('orders.accept');
    Route::post('/orders/{order}/accept-and-pack', [SellerOrderController::class, 'acceptAndPack'])->name('orders.acceptAndPack');
    Route::post('/orders/{order}/pack', [SellerOrderController::class, 'pack'])->name('orders.pack');
    Route::post('/orders/{order}/ready', [SellerOrderController::class, 'readyForPickup'])->name('orders.ready');
    Route::post('/orders/{order}/handover', [SellerOrderController::class, 'handover'])->name('orders.handover');
    Route::post('/orders/{order}/cancel', [SellerOrderController::class, 'cancel'])->name('orders.cancel');
    Route::post('/orders/{order}/cancellation-requests/{cancellation}/{decision}', [OrderCancellationController::class, 'decide'])
        ->where(['order' => '[1-9][0-9]{0,17}', 'cancellation' => '[1-9][0-9]{0,17}', 'decision' => 'approve|reject'])
        ->middleware('throttle:20,1')->name('orders.cancellation-review');
    Route::post('/orders/{order}/return-receipt', [SellerOrderController::class, 'receiveReturn'])->name('orders.return-receipt');
    Route::post('/orders/batch-ready', [SellerOrderController::class, 'batchReady'])->name('orders.batchReady');
    Route::get('/vouchers', [SellerVoucherController::class, 'index'])->name('vouchers.index');
    Route::post('/vouchers', [SellerVoucherController::class, 'store'])->name('vouchers.store');
    Route::patch('/vouchers/{voucher}/toggle', [SellerVoucherController::class, 'toggle'])->name('vouchers.toggle');
    Route::delete('/vouchers/{voucher}', [SellerVoucherController::class, 'destroy'])->name('vouchers.destroy');
    Route::get('/vouchers/products', [SellerVoucherController::class, 'products'])->name('vouchers.products');
    Route::get('/vouchers/{voucher}', [SellerVoucherController::class, 'show'])->name('vouchers.show');
    Route::patch('/vouchers/{voucher}', [SellerVoucherController::class, 'update'])->name('vouchers.update');
    Route::post('/vouchers/{voucher}/actions', [SellerVoucherController::class, 'action'])->name('vouchers.action');
    Route::prefix('sale-events')->name('sale-events.')->group(function () {
        Route::get('/', [SellerSaleEventController::class, 'index'])->name('index');
        Route::get('/{event}', [SellerSaleEventController::class, 'show'])->whereNumber('event')->name('show');
        Route::post('/{event}/products', [SellerSaleEventController::class, 'addProducts'])->whereNumber('event')->name('products.store');
        Route::delete('/{event}/products/{sale}', [SellerSaleEventController::class, 'removeProduct'])->whereNumber(['event', 'sale'])->name('products.destroy');
        Route::post('/{event}/vouchers', [SellerSaleEventController::class, 'addVoucher'])->whereNumber('event')->name('vouchers.store');
        Route::delete('/{event}/vouchers/{entry}', [SellerSaleEventController::class, 'removeVoucher'])->whereNumber(['event', 'entry'])->name('vouchers.destroy');
    });
    Route::prefix('promotions')->name('promotions.')->middleware(AdvertisementResponseHeaders::class)->group(function () {
        Route::get('/performance', [SellerPromotionController::class, 'report'])->name('performance');
        Route::get('/', [SellerPromotionController::class, 'index'])->name('index');
        Route::get('/create', [SellerPromotionController::class, 'create'])->name('create');
        Route::post('/', [SellerPromotionController::class, 'store'])->name('store');
        Route::post('/assist', [PromotionContentAssistantController::class, 'seller'])->middleware('throttle:12,1')->name('assist');
        Route::get('/artwork/{asset}', [SellerPromotionController::class, 'artwork'])->whereNumber('asset')->name('artwork');
        Route::get('/{advertisement}', [SellerPromotionController::class, 'show'])->whereNumber('advertisement')->name('show');
        Route::post('/{advertisement}/assist', [PromotionContentAssistantController::class, 'seller'])->whereNumber('advertisement')->middleware('throttle:12,1')->name('assist.existing');
        Route::post('/{advertisement}/draft', [SellerPromotionController::class, 'update'])->whereNumber('advertisement')->name('update');
        Route::post('/{advertisement}/actions', [SellerPromotionController::class, 'action'])->whereNumber('advertisement')->name('action');
        Route::get('/{advertisement}/preview', [SellerPromotionController::class, 'preview'])->whereNumber('advertisement')->name('preview');
    });
    Route::get('/messages', [ChatController::class, 'sellerInbox'])->name('messages.index');
    Route::post('/messages', [ChatController::class, 'sendMessage'])->name('messages.store');
    Route::get('/reviews', [SellerReviewController::class, 'index'])->name('reviews.index');
    Route::post('/reviews/{review}/reply', [SellerReviewController::class, 'reply'])->middleware('throttle:30,1')->name('reviews.reply');
    Route::post('/reviews/{review}/dispute', [SellerReviewController::class, 'dispute'])->middleware('throttle:20,1')->name('reviews.dispute');
    Route::get('/disputes', [SellerDisputeController::class, 'index'])->name('disputes.index');
    Route::get('/reports', [SellerDashboardController::class, 'reports'])->name('reports');
    Route::get('/settings', [SellerDashboardController::class, 'settings'])->name('settings');
    Route::post('/settings', [SellerDashboardController::class, 'updateSettings'])->name('settings.update');
    Route::get('/profile', [SellerDashboardController::class, 'profile'])->name('profile');
    Route::post('/profile', [SellerDashboardController::class, 'updateProfile'])->name('profile.update');
    Route::get('/shops', [SellerShopController::class, 'index'])->name('shops.index');
    Route::post('/shops/{shop}/resubmit', [SellerShopController::class, 'resubmit'])->name('shops.resubmit');
    Route::post('/shops/{shop}/pickup-location', [SellerShopController::class, 'pickupLocation'])->middleware('throttle:10,1')->name('shops.pickup-location');
    Route::get('/preview', [SellerDashboardController::class, 'previewStorefront'])->name('preview');
});

/*
|--------------------------------------------------------------------------
| Courier Portal Routes
|--------------------------------------------------------------------------
*/
Route::middleware(['auth', 'courier.approved'])->prefix('courier')->name('courier.')->group(function () use ($registerCodRoutes) {
    $registerCodRoutes(true);
    Route::get('/deliveries', [CourierDeliveryController::class, 'index'])->name('deliveries');
    Route::get('/navigation', [CourierDeliveryController::class, 'navigation'])->name('navigation');
    Route::get('/navigation/{reference}', [CourierDeliveryController::class, 'navigationStop'])->middleware('throttle:60,1')->name('navigation-stop');
    Route::post('/deliveries/{delivery}/claim', [CourierDeliveryController::class, 'claim'])->name('claim');
    Route::patch('/deliveries/{delivery}/status', [CourierDeliveryController::class, 'updateStatus'])->name('updateStatus');
    Route::get('/earnings', [CourierDeliveryController::class, 'earnings'])->name('earnings');
    Route::get('/messages', [CourierDeliveryController::class, 'messages'])->name('messages');
    Route::post('/messages/send', [CourierDeliveryController::class, 'sendMessage'])->name('messages.send');
    Route::post('/messages/read', [CourierDeliveryController::class, 'acknowledgeMessages'])->name('messages.read');
    Route::get('/profile', [CourierDeliveryController::class, 'profile'])->name('profile');
    Route::post('/company-requests', [RiderCompanyRequestController::class, 'store'])->middleware('throttle:10,1')->name('company-requests.store');
    Route::post('/company-requests/{companyRequest}/accept', [RiderCompanyRequestController::class, 'accept'])->middleware('throttle:10,1')->name('company-requests.accept');
    Route::post('/company-requests/{companyRequest}/decline', [RiderCompanyRequestController::class, 'decline'])->middleware('throttle:10,1')->name('company-requests.decline');
    Route::post('/company-requests/{companyRequest}/withdraw', [RiderCompanyRequestController::class, 'withdraw'])->middleware('throttle:10,1')->name('company-requests.withdraw');
    Route::patch('/profile/account', [CourierDeliveryController::class, 'updateProfile'])->name('profile.update');
    Route::put('/profile/password', [PasswordController::class, 'update'])->name('profile.password.update');
    Route::post('/profile/toggle-duty', [CourierDeliveryController::class, 'toggleDuty'])->name('toggleDuty');
    Route::get('/trips', fn () => redirect()->route('courier.earnings'))->name('trips');
});

/*
|--------------------------------------------------------------------------
| Admin Control Center Routes
|--------------------------------------------------------------------------
*/
Route::middleware(['auth', 'role:admin'])->prefix('admin')->name('admin.')->group(function () use ($registerResourceRestrictionRoutes, $registerCodRoutes) {
    $registerCodRoutes(true);
    $registerResourceRestrictionRoutes();
    Route::get('/dashboard', [AdminDashboardController::class, 'index'])->name('dashboard');
    Route::get('/users', [AdminDashboardController::class, 'users'])->name('users');
    Route::get('/account-reviews', [AccountReviewController::class, 'index'])->name('account-reviews.index');
    Route::get('/account-reviews/{reviewRequest}', [AccountReviewController::class, 'show'])->where('reviewRequest', '[1-9][0-9]{0,17}')->name('account-reviews.show');
    Route::post('/account-reviews/{reviewRequest}/decision', [AccountReviewController::class, 'decide'])->where('reviewRequest', '[1-9][0-9]{0,17}')->middleware('throttle:20,1')->name('account-reviews.decide');
    Route::get('/users/{userId}/context', [GovernanceHistoryController::class, 'account'])->whereNumber('userId')->name('users.context');
    Route::get('/users/{user}/closure', [AccountClosureController::class, 'show'])->whereNumber('user')->name('users.closure');
    Route::post('/users/{user}/closure', [AccountClosureController::class, 'store'])->whereNumber('user')->name('users.closure.store');
    Route::get('/users/{user}/activity', [AccountRestrictionController::class, 'show'])->name('users.activity');
    Route::get('/identity-corrections', [IdentityCorrectionController::class, 'index'])->name('identity-corrections.index');
    Route::get('/users/{user}/identity-corrections', [IdentityCorrectionController::class, 'show'])->name('identity-corrections.show');
    Route::post('/users/{user}/identity-corrections', [IdentityCorrectionController::class, 'store'])->name('identity-corrections.submit');
    Route::post('/identity-corrections/{correction}/decision', [IdentityCorrectionController::class, 'decide'])->name('identity-corrections.decide');
    Route::post('/users/{user}/activity', [AccountRestrictionController::class, 'store'])->name('users.activity.store');
    Route::get('/shops', [AdminShopReviewController::class, 'index'])->name('shops.index');
    Route::post('/shops/bulk', [AdminShopReviewController::class, 'bulk'])->name('shops.bulk');
    Route::post('/shops/{shop}/approve', [AdminShopReviewController::class, 'approve'])->name('shops.approve');
    Route::post('/shops/{shop}/reject', [AdminShopReviewController::class, 'reject'])->name('shops.reject');
    Route::get('/kyc', [AdminKycController::class, 'index'])->name('kyc.index');
    Route::post('/kyc/bulk', [AdminKycController::class, 'bulk'])->name('kyc.bulk');
    Route::post('/kyc/{user}/approve', [AdminKycController::class, 'approve'])->name('kyc.approve');
    Route::post('/kyc/{user}/reject', [AdminKycController::class, 'reject'])->name('kyc.reject');
    Route::get('/products', [AdminDashboardController::class, 'products'])->name('products');
    Route::get('/vouchers', [VoucherCampaignController::class, 'index'])->name('vouchers.index');
    Route::post('/vouchers', [VoucherCampaignController::class, 'store'])->name('vouchers.store');
    Route::get('/vouchers/{voucher}', [VoucherCampaignController::class, 'show'])->name('vouchers.show');
    Route::patch('/vouchers/{voucher}', [VoucherCampaignController::class, 'update'])->name('vouchers.update');
    Route::post('/vouchers/{voucher}/actions', [VoucherCampaignController::class, 'action'])->name('vouchers.action');
    Route::prefix('sale-events')->name('sale-events.')->group(function () {
        Route::get('/', [AdminSaleEventController::class, 'index'])->name('index');
        Route::get('/create', [AdminSaleEventController::class, 'create'])->name('create');
        Route::post('/', [AdminSaleEventController::class, 'store'])->name('store');
        Route::get('/{event}', [AdminSaleEventController::class, 'show'])->whereNumber('event')->name('show');
        Route::post('/{event}', [AdminSaleEventController::class, 'update'])->whereNumber('event')->name('update');
        Route::post('/{event}/end', [AdminSaleEventController::class, 'end'])->whereNumber('event')->name('end');
        Route::post('/{event}/vouchers', [AdminSaleEventController::class, 'addVoucher'])->whereNumber('event')->name('vouchers.store');
        Route::delete('/{event}/vouchers/{entry}', [AdminSaleEventController::class, 'removeVoucher'])->whereNumber(['event', 'entry'])->name('vouchers.destroy');
        Route::delete('/{event}/products/{sale}', [AdminSaleEventController::class, 'removeProduct'])->whereNumber(['event', 'sale'])->name('products.destroy');
    });
    Route::prefix('advertisements')->name('advertisements.')->middleware(AdvertisementResponseHeaders::class)->group(function () {
        Route::get('/performance', [AdminAdvertisementController::class, 'report'])->name('performance');
        Route::get('/', [AdminAdvertisementController::class, 'index'])->name('index');
        Route::get('/create', [AdminAdvertisementController::class, 'create'])->name('create');
        Route::post('/', [AdminAdvertisementController::class, 'store'])->name('store');
        Route::post('/import', [AdminAdvertisementController::class, 'import'])->name('import');
        Route::post('/assist', [PromotionContentAssistantController::class, 'admin'])->middleware('throttle:12,1')->name('assist');
        Route::get('/artwork/{asset}', [AdminAdvertisementController::class, 'artwork'])->whereNumber('asset')->name('artwork');
        Route::get('/{advertisement}', [AdminAdvertisementController::class, 'show'])->whereNumber('advertisement')->name('show');
        Route::post('/{advertisement}/assist', [PromotionContentAssistantController::class, 'admin'])->whereNumber('advertisement')->middleware('throttle:12,1')->name('assist.existing');
        Route::post('/{advertisement}/draft', [AdminAdvertisementController::class, 'update'])->whereNumber('advertisement')->name('update');
        Route::post('/{advertisement}/actions', [AdminAdvertisementController::class, 'action'])->whereNumber('advertisement')->name('action');
        Route::post('/{advertisement}/review', [AdminAdvertisementController::class, 'review'])->whereNumber('advertisement')->name('review');
        Route::get('/{advertisement}/preview', [AdminAdvertisementController::class, 'preview'])->whereNumber('advertisement')->name('preview');
    });
    Route::post('/products/moderation/bulk', [ProductModerationController::class, 'bulk'])->name('products.moderation.bulk');
    Route::get('/products/{product}/moderation', [ProductModerationController::class, 'show'])->name('products.moderation');
    Route::post('/products/{product}/moderation', [ProductModerationController::class, 'store'])->name('products.moderation.store');
    Route::get('/logistics', [LogisticsHubController::class, 'index'])->name('logistics');
    Route::get('/monitoring', fn () => redirect('/governance/monitoring'))->name('monitoring');
    Route::get('/moderation', fn () => redirect('/governance/moderation'))->name('moderation');
});

/*
|--------------------------------------------------------------------------
| Logistics Hub Workstation Routes
|--------------------------------------------------------------------------
*/
Route::prefix('hub')->name('hub.')->group(function () use ($registerResourceRestrictionRoutes, $registerCodRoutes, $registerParcelRecoveryRoutes) {
    Route::get('/', function (Request $request) {
        $user = auth()->user();
        if ($user) {
            return app(RoleMiddleware::class)->handle(
                $request,
                fn (Request $request) => app(LogisticsHubWorkstationController::class)->index($request)->toResponse($request),
                'logistics', 'admin',
            );
        }

        return app(AuthenticatedSessionController::class)->createHub();
    })->name('index');

    Route::middleware(['auth', 'role:logistics,admin'])->group(function () use ($registerResourceRestrictionRoutes, $registerCodRoutes, $registerParcelRecoveryRoutes) {
        $registerParcelRecoveryRoutes(true);
        $registerCodRoutes(true);
        $registerResourceRestrictionRoutes();
        Route::get('/dashboard', [LogisticsHubWorkstationController::class, 'dashboard'])->name('dashboard');
        Route::get('/network', [LogisticsHubWorkstationController::class, 'network'])->name('network');
        Route::get('/company-setup', [CompanySetupController::class, 'index'])->name('company-setup.index');
        Route::post('/company-setup/{company}/hubs', [CompanySetupController::class, 'hub'])->middleware('throttle:10,1')->name('company-setup.hubs');
        Route::post('/company-setup/{company}/staff', [CompanySetupController::class, 'staff'])->middleware('throttle:10,1')->name('company-setup.staff');
        Route::post('/company-setup/{company}/tariff', [CompanySetupController::class, 'tariff'])->middleware('throttle:10,1')->name('company-setup.tariff');
        Route::post('/company-setup/{company}/staff/{staff}/temporary-password', [CompanySetupController::class, 'temporaryPassword'])->middleware('throttle:5,1')->name('company-setup.temporary-password');
        Route::post('/company-setup/{company}/hubs/{hub}/coverage', [CompanySetupController::class, 'coverage'])->middleware('throttle:10,1')->name('company-setup.coverage');
        Route::post('/company-setup/{company}/hubs/{hub}/location', [CompanySetupController::class, 'location'])->middleware('throttle:10,1')->name('company-setup.location');
        Route::put('/rider-request-intake', [RiderCompanyIntakeController::class, 'update'])->middleware('throttle:10,1')->name('rider-request-intake');
        Route::post('/rider-invitations', [RiderCompanyOfferController::class, 'invite'])->middleware('throttle:10,1')->name('rider-invitations');
        Route::post('/rider-company-requests/{companyRequest}/offers', [RiderCompanyOfferController::class, 'store'])->middleware('throttle:10,1')->name('rider-company-requests.offers');
        Route::post('/rider-company-requests/{companyRequest}/reject', [RiderCompanyOfferController::class, 'reject'])->middleware('throttle:10,1')->name('rider-company-requests.reject');
        Route::post('/rider-company-requests/{companyRequest}/cancel', [RiderCompanyOfferController::class, 'cancel'])->middleware('throttle:10,1')->name('rider-company-requests.cancel');
        Route::get('/fleet', [LogisticsHubWorkstationController::class, 'fleet'])->name('fleet');
        Route::post('/fleet', [LogisticsHubWorkstationController::class, 'storeFleet'])->middleware('throttle:20,1')->name('fleet.store');
        Route::put('/fleet/{vehicle}', [LogisticsHubWorkstationController::class, 'updateFleet'])->middleware('throttle:20,1')->name('fleet.update');
        Route::get('/manifests', [LogisticsManifestController::class, 'index'])->name('manifests.index');
        Route::get('/mother-bags', [MotherBagController::class, 'index'])->name('mother-bags.index');
        Route::post('/mother-bags', [MotherBagController::class, 'store'])->middleware('throttle:30,1')->name('mother-bags.store');
        Route::post('/mother-bags/pack', [MotherBagController::class, 'pack'])->middleware('throttle:60,1');
        Route::post('/mother-bags/{bag}/dispatch', [MotherBagController::class, 'dispatch'])->whereUuid('bag')->middleware('throttle:30,1')->name('mother-bags.dispatch');
        Route::post('/mother-bags/{bag}/{action}', [MotherBagController::class, 'command'])->whereUuid('bag')->where('action', 'add|remove|seal|reopen|load|unload|open')->middleware('throttle:60,1')->name('mother-bags.command');
        Route::get('/manifests/{manifest}', [LogisticsManifestController::class, 'show'])->whereNumber('manifest')->name('manifests.show');
        Route::post('/manifests', [LogisticsManifestController::class, 'store'])->name('manifests.store');
        Route::post('/manifests/trips', [LogisticsManifestController::class, 'storeTrip'])->middleware('throttle:30,1');
        Route::post('/manifests/trips/{trip}/return-sacks', [LogisticsManifestController::class, 'packReturnSack'])->whereNumber('trip')->middleware('throttle:60,1');
        Route::post('/manifests/trips/{trip}/return-sacks/{bag}/{bagAction}', [LogisticsManifestController::class, 'returnSackCommand'])->whereNumber('trip')->whereUuid('bag')->whereIn('bagAction', ['seal', 'reopen', 'remove', 'open'])->middleware('throttle:60,1');
        Route::post('/manifests/trips/{trip}/{action}', [LogisticsManifestController::class, 'tripCommand'])->whereNumber('trip')->whereIn('action', ['dispatch', 'cancel', 'close'])->middleware('throttle:30,1');
        Route::post('/manifests/{manifest}/transport-arrival', [LogisticsManifestController::class, 'transportArrival'])->whereNumber('manifest')->middleware('throttle:30,1');
        Route::post('/manifests/{manifest}/whole-transport-loss', [LogisticsManifestController::class, 'wholeTransportLoss'])->whereNumber('manifest')->middleware('throttle:30,1');
        Route::get('/manifests/{manifest}/whole-transport-loss/proof', [LogisticsManifestController::class, 'wholeTransportLossProof'])->whereNumber('manifest')->middleware('throttle:60,1');
        Route::post('/manifests/{manifest}/{action}', [LogisticsManifestController::class, 'command'])
            ->whereNumber('manifest')->where('action', 'load|remove|seal|reopen|dispatch|receive|close|close-recovery|report-discrepancy|correct-discrepancy|resolve-discrepancy')->name('manifests.command');
        Route::get('/deliveries', [LogisticsHubWorkstationController::class, 'deliveries'])->name('deliveries');
        Route::get('/delivery-recovery', [DeliveryRecoveryController::class, 'index'])->name('recovery.index');
        Route::post('/delivery-recovery/{delivery}/retry', [DeliveryRecoveryController::class, 'approve'])->name('recovery.retry');
        Route::get('/delivery-attempts/{attempt}/proof', [DeliveryRecoveryController::class, 'proof'])->name('recovery.proof');
        Route::get('/counter', [LogisticsHubWorkstationController::class, 'counter'])->name('counter');
        Route::post('/counter/hours', [LogisticsHubWorkstationController::class, 'pickupHours'])->name('counter.hours');
        Route::post('/switch-hub', [LogisticsHubWorkstationController::class, 'switchHub'])->name('switchHub');
        Route::post('/placements', [LogisticsHubWorkstationController::class, 'placeResource'])->name('placements');
        Route::get('/team', [HubTeamController::class, 'index'])->name('team');
        Route::post('/team/staff', [HubTeamController::class, 'store'])->middleware('throttle:10,1')->name('team.staff');
        Route::patch('/handlers/{handler}/job-role', [LogisticsHubWorkstationController::class, 'updateHandlerJobRole'])->whereNumber('handler')->name('handlers.job-role');
        Route::get('/scan', [LogisticsHubWorkstationController::class, 'scanStation'])->name('scan.station');
        Route::post('/scan', [LogisticsHubWorkstationController::class, 'scanIntake'])->name('scan');
        Route::post('/scan/batch', [LogisticsHubWorkstationController::class, 'scanBatch'])->middleware('throttle:120,1')->name('scan.batch');
        Route::post('/scan/fast-dispatch', [LogisticsHubWorkstationController::class, 'fastDispatch'])->name('scan.fast-dispatch');
        Route::get('/corridor-staging', [LogisticsHubWorkstationController::class, 'corridorStaging'])->name('corridor-staging');
        Route::get('/command-sheet', [LogisticsHubWorkstationController::class, 'commandSheet'])->name('command-sheet');
        Route::post('/sort', [LogisticsHubWorkstationController::class, 'sortBarangay'])->name('sort');
        Route::post('/deliveries/{delivery}/assign-rider', [LogisticsHubWorkstationController::class, 'assignRider'])->name('assignRider');
        Route::post('/deliveries/{delivery}/reassign-rider', [SlaMonitoringController::class, 'reassignRider'])->whereNumber('delivery')->middleware('throttle:30,1')->name('deliveries.reassign-rider');
        Route::post('/pickup-pauses', [SlaMonitoringController::class, 'storePickupPause'])->middleware('throttle:20,1')->name('pickup-pauses.store');
        Route::post('/pickup-pauses/{pause}/resume', [SlaMonitoringController::class, 'resumePickupPause'])->whereNumber('pause')->middleware('throttle:20,1')->name('pickup-pauses.resume');
        Route::get('/monitoring', fn () => redirect('/governance/monitoring'))->name('monitoring');
        Route::get('/moderation', fn () => redirect('/governance/moderation'))->name('moderation');
        Route::post('/release', [LogisticsHubWorkstationController::class, 'releasePickup'])->name('release');
    });
});

require __DIR__.'/auth.php';
