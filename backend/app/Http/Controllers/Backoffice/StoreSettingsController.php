<?php

namespace App\Http\Controllers\Backoffice;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Coupon;
use App\Models\DeliveryZone;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StoreSettingsController extends Controller
{
    /* ------------------------------------------------------------ Coupons */

    public function coupons(): JsonResponse
    {
        $coupons = Coupon::query()->orderByDesc('created_at')->get();

        return response()->json(['data' => $coupons]);
    }

    public function storeCoupon(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:40', 'unique:coupons,code'],
            'description' => ['nullable', 'string', 'max:255'],
            'type' => ['required', Rule::in([Coupon::TYPE_FIXED, Coupon::TYPE_PERCENT])],
            'value' => ['required', 'integer', 'min:1'],
            'min_order_amount' => ['nullable', 'integer', 'min:0'],
            'max_discount' => ['nullable', 'integer', 'min:1'],
            'usage_limit' => ['nullable', 'integer', 'min:1'],
            'expires_at' => ['nullable', 'date'],
            'is_first_order_only' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $validated['code'] = strtoupper(trim($validated['code']));
        $validated['min_order_amount'] = (int) ($validated['min_order_amount'] ?? 0);

        $coupon = Coupon::create($validated);

        AuditLogger::log(
            action: 'coupon_created',
            description: "Created promo code {$coupon->code}",
            auditable: $coupon,
            newValues: $validated,
        );

        return response()->json(['data' => $coupon], 201);
    }

    public function updateCoupon(Request $request, Coupon $coupon): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['sometimes', 'string', 'max:40', Rule::unique('coupons', 'code')->ignore($coupon->id)],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'type' => ['sometimes', Rule::in([Coupon::TYPE_FIXED, Coupon::TYPE_PERCENT])],
            'value' => ['sometimes', 'integer', 'min:1'],
            'min_order_amount' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'max_discount' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'usage_limit' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'expires_at' => ['sometimes', 'nullable', 'date'],
            'is_first_order_only' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }
        if (array_key_exists('min_order_amount', $validated) && $validated['min_order_amount'] === null) {
            $validated['min_order_amount'] = 0;
        }

        $old = $coupon->only(array_keys($validated));
        $coupon->update($validated);

        AuditLogger::log(
            action: 'coupon_updated',
            description: "Updated promo code {$coupon->code}",
            auditable: $coupon,
            oldValues: $old,
            newValues: $validated,
        );

        return response()->json(['data' => $coupon->fresh()]);
    }

    public function destroyCoupon(Coupon $coupon): JsonResponse
    {
        $code = $coupon->code;
        $coupon->delete();

        AuditLogger::log(
            action: 'coupon_deleted',
            description: "Deleted promo code {$code}",
        );

        return response()->json(['message' => 'Promo code deleted.']);
    }

    /* ----------------------------------------------------- Delivery Zones */

    public function deliveryZones(): JsonResponse
    {
        $zones = DeliveryZone::query()->ordered()->get();

        return response()->json(['data' => $zones]);
    }

    public function storeDeliveryZone(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'fee' => ['required', 'integer', 'min:0'],
            'free_above' => ['nullable', 'integer', 'min:1'],
            'position' => ['nullable', 'integer', 'min:0', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $baseSlug = Str::slug($validated['name']);
        $slug = $baseSlug;
        $i = 1;
        while (DeliveryZone::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$i}";
            $i++;
        }

        $zone = DeliveryZone::create([
            'slug' => $slug,
            'name' => $validated['name'],
            'fee' => (int) $validated['fee'],
            'free_above' => $validated['free_above'] ?? null,
            'position' => (int) ($validated['position'] ?? (DeliveryZone::max('position') + 1)),
            'is_active' => $validated['is_active'] ?? true,
        ]);

        AuditLogger::log(
            action: 'delivery_zone_created',
            description: "Created delivery zone {$zone->name}",
            auditable: $zone,
            newValues: $zone->toArray(),
        );

        return response()->json(['data' => $zone], 201);
    }

    public function updateDeliveryZone(Request $request, DeliveryZone $deliveryZone): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'fee' => ['sometimes', 'integer', 'min:0'],
            'free_above' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $old = $deliveryZone->only(array_keys($validated));
        $deliveryZone->update($validated);

        AuditLogger::log(
            action: 'delivery_zone_updated',
            description: "Updated delivery zone {$deliveryZone->name}",
            auditable: $deliveryZone,
            oldValues: $old,
            newValues: $validated,
        );

        return response()->json(['data' => $deliveryZone->fresh()]);
    }

    public function destroyDeliveryZone(DeliveryZone $deliveryZone): JsonResponse
    {
        $name = $deliveryZone->name;
        $deliveryZone->delete();

        AuditLogger::log(
            action: 'delivery_zone_deleted',
            description: "Deleted delivery zone {$name}",
        );

        return response()->json(['message' => 'Delivery zone deleted.']);
    }

    /* --------------------------------------------------------- Categories */

    public function categories(): JsonResponse
    {
        $categories = Category::query()
            ->withCount('products')
            ->ordered()
            ->get();

        return response()->json(['data' => $categories]);
    }

    public function storeCategory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:255'],
            'position' => ['nullable', 'integer', 'min:0', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $baseSlug = Str::slug($validated['name']);
        $slug = $baseSlug;
        $i = 1;
        while (Category::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$i}";
            $i++;
        }

        $category = Category::create([
            'slug' => $slug,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'position' => (int) ($validated['position'] ?? (Category::max('position') + 1)),
            'is_active' => $validated['is_active'] ?? true,
        ]);

        AuditLogger::log(
            action: 'category_created',
            description: "Created category {$category->name}",
            auditable: $category,
            newValues: $category->toArray(),
        );

        return response()->json(['data' => $category->loadCount('products')], 201);
    }

    public function updateCategory(Request $request, Category $category): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:999'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $old = $category->only(array_keys($validated));
        $category->update($validated);

        AuditLogger::log(
            action: 'category_updated',
            description: "Updated category {$category->name}",
            auditable: $category,
            oldValues: $old,
            newValues: $validated,
        );

        return response()->json(['data' => $category->fresh()->loadCount('products')]);
    }

    public function destroyCategory(Category $category): JsonResponse
    {
        if ($category->products()->exists()) {
            return response()->json([
                'message' => 'Cannot delete a category that still has products assigned to it. Reassign or remove its products first.',
            ], 422);
        }

        $name = $category->name;
        $category->delete();

        AuditLogger::log(
            action: 'category_deleted',
            description: "Deleted category {$name}",
        );

        return response()->json(['message' => 'Category deleted.']);
    }
}
