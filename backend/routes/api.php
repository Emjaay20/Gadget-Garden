<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\Backoffice\AuditLogController;
use App\Http\Controllers\Backoffice\CustomerController as BackofficeCustomerController;
use App\Http\Controllers\Backoffice\ImageController;
use App\Http\Controllers\Backoffice\InventoryController;
use App\Http\Controllers\Backoffice\OfferController as BackofficeOfferController;
use App\Http\Controllers\Backoffice\OrderController as BackofficeOrderController;
use App\Http\Controllers\Backoffice\ProductEnrichmentController;
use App\Http\Controllers\Backoffice\ReportsController;
use App\Http\Controllers\Backoffice\StoreSettingsController;
use App\Http\Controllers\Shop\AiAssistantController;
use App\Http\Controllers\Shop\CatalogueController;
use App\Http\Controllers\Shop\CouponController;
use App\Http\Controllers\Shop\CustomerAuthController;
use App\Http\Controllers\Shop\CustomerPasswordController;
use App\Http\Controllers\Shop\OfferController as ShopOfferController;
use App\Http\Controllers\Shop\OrderController;
use App\Http\Controllers\Shop\PaymentController;
use App\Http\Controllers\Shop\ProductController;
use App\Http\Controllers\Shop\WishlistController;
use App\Http\Controllers\StaffController;
use App\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Internal probe, independent of the shopper rate limit.
Route::get('/ready', function () {
    $catalogue = app(ProductController::class)->index(Request::create('/api/shop/products', 'GET', ['per_page' => 1]));
    abort_unless($catalogue->isSuccessful(), 503);

    return response('OK');
});

/*
|--------------------------------------------------------------------------
| API routes
|--------------------------------------------------------------------------
|
| Two audiences, with opposite trust models:
|
|   - Staff routes (`auth:sanctum` + `active`) — the backoffice.
|   - Public shop routes — unauthenticated by design. There are no customer
|     accounts; buyers become `customers` rows at checkout. Those arrive in
|     phase 2 and must be throttled and CORS-limited to the storefront origin.
|
| Permission strings always come from App\Support\Permissions. Never inline one.
|
*/

/*
| The internal Next server reads the public catalogue for the whole store.
| Keep its budget separate from logins, write operations and private links.
*/
Route::middleware('throttle:300,1,catalogue')->prefix('shop')->group(function () {
    // Before the {slug} route, or "filters" is read as a product slug.
    Route::get('/products/filters', [ProductController::class, 'filters']);
    Route::get('/products', [ProductController::class, 'index']);
    Route::get('/products/{slug}', [ProductController::class, 'show']);

    Route::get('/categories', [CatalogueController::class, 'categories']);
    Route::get('/delivery-zones', [CatalogueController::class, 'deliveryZones']);
    Route::get('/checkout-options', [CatalogueController::class, 'checkoutOptions']);
});

Route::middleware('throttle:60,1,shop')->prefix('shop')->group(function () {
    // Re-prices and re-checks a cart. Not a mutation, despite the verb.
    Route::post('/cart', [OrderController::class, 'validateCart']);

    // Promo code validation
    Route::post('/coupons/validate', [CouponController::class, 'validateCoupon']);

    // Customer auth (public)
    Route::post('/auth/register', [CustomerAuthController::class, 'register']);
    Route::post('/auth/forgot-password', [CustomerPasswordController::class, 'requestLink'])->middleware('throttle:8,1,forgot');
    Route::post('/auth/reset-password', [CustomerPasswordController::class, 'reset'])->middleware('throttle:10,1,reset');
    Route::post('/auth/login', [CustomerAuthController::class, 'login']);

    Route::get('/orders/{reference}', [OrderController::class, 'show']);
    Route::get('/wishlists/{slug}', [WishlistController::class, 'shared']);

    // AI Store Assistant (Laptop Matchmaker)
    Route::post('/ai/recommend', [AiAssistantController::class, 'recommend']);
});

/*
| Authenticated Customer Portal.
*/
Route::middleware(['auth:sanctum'])->prefix('shop')->group(function () {
    Route::get('/auth/me', [CustomerAuthController::class, 'me']);
    Route::post('/auth/logout', [CustomerAuthController::class, 'logout']);
    Route::get('/customer/orders', [CustomerAuthController::class, 'orders']);
    Route::get('/customer/orders/{reference}', [CustomerAuthController::class, 'order']);
    Route::post('/customer/addresses', [CustomerAuthController::class, 'saveAddress']);
    Route::get('/customer/wishlist', [WishlistController::class, 'show']);
    Route::patch('/customer/wishlist', [WishlistController::class, 'update']);
    Route::post('/customer/wishlist/items', [WishlistController::class, 'storeItem']);
    Route::delete('/customer/wishlist/items/{item}', [WishlistController::class, 'destroyItem']);
});

/*
| Checkout gets its own, tighter throttle. It writes rows, takes locks and
| reserves real stock, so it must not sit behind the same 60/minute ceiling as
| browsing — a script hammering it would hold machines off the shelf even while
| failing.
*/
Route::middleware('throttle:10,1,checkout')->group(function () {
    Route::post('/shop/orders', [OrderController::class, 'store']);

    // Minting a virtual account is an outbound call to the provider.
    Route::post('/shop/payments/initialize', [PaymentController::class, 'initialize']);

    /*
     | Polled by the pay page while the customer transfers, so the ceiling is
     | higher than checkout's — but still bounded, because each call can hit the
     | provider. The storefront polls every 6s, well inside this.
     */
    Route::post('/shop/payments/verify', [PaymentController::class, 'verify'])
        ->withoutMiddleware('throttle:10,1,checkout')
        ->middleware('throttle:payment-poll');

    // Customer offers.
    Route::post('/shop/offers', [ShopOfferController::class, 'store']);
    Route::get('/shop/offers/{reference}', [ShopOfferController::class, 'show']);
    Route::post('/shop/offers/{reference}/accept-counter', [ShopOfferController::class, 'acceptCounter']);

    // DEV ONLY — 404s unless the mock gateway is bound.
    Route::post('/shop/payments/mock-settle', [PaymentController::class, 'mockSettle']);
});

/*
| The provider's collection webhook.
|
| NO THROTTLE. Xendify retries up to ten times, and a 429 would look to them
| like a delivery failure and invite more retries — while a legitimately busy
| moment (several customers paying at once) is exactly when it must not be
| refused. Authentication is the control here, not rate limiting.
*/
Route::post(
    '/shop/payments/webhook/{provider}',
    [PaymentController::class, 'webhook'],
);

Route::post('/login', [AuthController::class, 'login'])
    // Brute-force ceiling: 30/min prevents locking out staff while protecting against automated attacks.
    ->middleware(app()->environment('local') ? 'throttle:60,1' : 'throttle:30,1');

Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::patch('/me', [AuthController::class, 'updateProfile']);
    Route::post('/logout', [AuthController::class, 'logout']);

    /*
    | Inventory. Reading is `inventory.view`; moving stock is `inventory.manage`.
    | Pricing is deliberately NOT here — that is `catalogue.manage`, so a manager
    | can receive a shipment without being able to reprice it.
    */
    Route::middleware('permission:'.Permissions::INVENTORY_VIEW)->group(function () {
        Route::get('/inventory', [InventoryController::class, 'index']);
        Route::get('/inventory/categories', [InventoryController::class, 'categories']);
        Route::get('/inventory/export', [InventoryController::class, 'export']);
        Route::get('/inventory/movements', [InventoryController::class, 'movements']);
        Route::get('/inventory/{product:slug}', [InventoryController::class, 'show']);
        Route::get('/inventory/{product:slug}/units', [InventoryController::class, 'units']);
    });

    Route::middleware('permission:'.Permissions::INVENTORY_MANAGE)->group(function () {
        Route::post('/inventory', [InventoryController::class, 'store']);
        Route::post('/inventory/bulk', [InventoryController::class, 'bulk']);
        Route::post('/inventory/import', [InventoryController::class, 'import']);
        Route::post('/inventory/listing-preview', [ProductEnrichmentController::class, 'previewListing'])
            ->middleware('throttle:12,1');
        Route::post('/inventory/{product:slug}/duplicate', [InventoryController::class, 'duplicate']);
        Route::patch('/inventory/{product:slug}', [InventoryController::class, 'update']);
        Route::delete('/inventory/{product:slug}', [InventoryController::class, 'destroy']);
        Route::post('/inventory/{product:slug}/units', [InventoryController::class, 'storeUnits']);

        Route::patch('/inventory/units/{unit:sku}', [InventoryController::class, 'updateUnit']);
        Route::delete('/inventory/units/{unit:sku}', [InventoryController::class, 'destroyUnit']);
        Route::post('/inventory/{product:slug}/stock-movements', [InventoryController::class, 'storeMovement']);

        // Photography & Media Management
        Route::post('/inventory/{product:slug}/images', [ImageController::class, 'uploadProductImage']);
        Route::post('/inventory/units/{unit:sku}/images', [ImageController::class, 'uploadUnitImage']);
        Route::delete('/inventory/images/{image}', [ImageController::class, 'destroy']);

        // AI Catalog Auto-Fill & Media Discovery
        Route::post('/inventory/{product:slug}/enrich', [ProductEnrichmentController::class, 'enrich']);

        // Store Controls (Coupons, Delivery Zones, Categories)
        Route::get('/store/coupons', [StoreSettingsController::class, 'coupons']);
        Route::post('/store/coupons', [StoreSettingsController::class, 'storeCoupon']);
        Route::patch('/store/coupons/{coupon}', [StoreSettingsController::class, 'updateCoupon']);
        Route::delete('/store/coupons/{coupon}', [StoreSettingsController::class, 'destroyCoupon']);

        Route::get('/store/delivery-zones', [StoreSettingsController::class, 'deliveryZones']);
        Route::post('/store/delivery-zones', [StoreSettingsController::class, 'storeDeliveryZone']);
        Route::patch('/store/delivery-zones/{deliveryZone}', [StoreSettingsController::class, 'updateDeliveryZone']);
        Route::delete('/store/delivery-zones/{deliveryZone}', [StoreSettingsController::class, 'destroyDeliveryZone']);

        Route::get('/store/categories', [StoreSettingsController::class, 'categories']);
        Route::post('/store/categories', [StoreSettingsController::class, 'storeCategory']);
        Route::patch('/store/categories/{category}', [StoreSettingsController::class, 'updateCategory']);
        Route::delete('/store/categories/{category}', [StoreSettingsController::class, 'destroyCategory']);
    });

    // Fulfilment.
    Route::middleware('permission:'.Permissions::ORDERS_VIEW)->group(function () {
        Route::get('/orders', [BackofficeOrderController::class, 'index']);
        Route::get('/orders/export', [BackofficeOrderController::class, 'export']);
        Route::get('/orders/{reference}', [BackofficeOrderController::class, 'show']);
    });

    Route::middleware('permission:'.Permissions::ORDERS_MANAGE)->group(function () {
        Route::patch('/orders/{reference}', [BackofficeOrderController::class, 'update']);
        Route::post('/orders/manual', [BackofficeOrderController::class, 'storeManual']);
        Route::post('/orders/{reference}/notes', [BackofficeOrderController::class, 'addNote']);
        Route::post('/orders/{reference}/verify-offline-payment', [BackofficeOrderController::class, 'verifyOfflinePayment']);
    });

    // Offer negotiation desk.
    Route::middleware('permission:'.Permissions::OFFERS_MANAGE)->group(function () {
        Route::get('/offers', [BackofficeOfferController::class, 'index']);
        Route::get('/offers/{reference}', [BackofficeOfferController::class, 'show']);
        Route::post('/offers/{reference}/accept', [BackofficeOfferController::class, 'accept']);
        Route::post('/offers/{reference}/counter', [BackofficeOfferController::class, 'counter']);
        Route::post('/offers/{reference}/decline', [BackofficeOfferController::class, 'decline']);
    });

    // Customers directory.
    Route::middleware('permission:'.Permissions::CUSTOMERS_VIEW)->group(function () {
        Route::get('/customers', [BackofficeCustomerController::class, 'index']);
        Route::get('/customers/{customer}', [BackofficeCustomerController::class, 'show']);
    });

    // Audit trail.
    Route::middleware('permission:'.Permissions::AUDIT_VIEW)->group(function () {
        Route::get('/audit-logs', [AuditLogController::class, 'index']);
    });

    // Revenue and margin. `reports.view` is separate from fulfilment because it
    // exposes what the business paid.
    Route::middleware('permission:'.Permissions::REPORTS_VIEW)->group(function () {
        Route::get('/reports', [ReportsController::class, 'index']);
    });

    Route::middleware('permission:'.Permissions::STAFF_MANAGE)->group(function () {
        Route::get('/staff', [StaffController::class, 'index']);
        Route::post('/staff', [StaffController::class, 'store']);
        Route::get('/staff/{staff}', [StaffController::class, 'show']);
        Route::patch('/staff/{staff}', [StaffController::class, 'update']);
    });
});
