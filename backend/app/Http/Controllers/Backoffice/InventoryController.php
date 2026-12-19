<?php

namespace App\Http\Controllers\Backoffice;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProductResource;
use App\Http\Resources\ProductUnitResource;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\StockMovement;
use App\Models\UnitEvent;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Stock, as the shop floor sees it.
 *
 * Behind `inventory.view` to read and `inventory.manage` to move. Pricing lives
 * on a different permission (`catalogue.manage`) and a different controller —
 * receiving a shipment and deciding what it sells for are two different kinds of
 * trust.
 */
class InventoryController extends Controller
{
    /**
     * GET /api/inventory  ?search=&low_stock=&kind=
     *
     * Unlike the storefront listing, this shows EVERYTHING — inactive listings
     * and sold-out ones included. Staff need to see the thing that has run out;
     * that is the whole point of the page.
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'kind' => ['nullable', 'in:unit,stocked'],
            'category' => ['nullable', 'string', 'max:100'],
            'brand' => ['nullable', 'string', 'max:80'],
            'status' => ['nullable', 'in:active,draft,low_stock,out_of_stock'],
            'featured' => ['nullable', 'boolean'],
            'low_stock' => ['nullable', 'boolean'],
            'sort' => ['nullable', 'in:name_asc,name_desc,newest,price_asc,price_desc'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Product::query()
            ->withAvailability()
            ->with(['category', 'images']);

        if ($search = $validated['search'] ?? null) {
            $term = '%'.str_replace('%', '\%', $search).'%';

            $query->where(fn ($q) => $q
                ->where('name', 'ilike', $term)
                ->orWhere('brand', 'ilike', $term)
                ->orWhere('slug', 'ilike', $term)
                ->orWhereHas('units', fn ($uq) => $uq
                    ->where('sku', 'ilike', $term)
                    ->orWhere('serial', 'ilike', $term)
                ));
        }

        if ($kind = $validated['kind'] ?? null) {
            $query->where('kind', $kind);
        }

        if ($category = $validated['category'] ?? null) {
            $query->whereHas('category', fn ($cq) => $cq->where('slug', $category));
        }

        if ($brand = $validated['brand'] ?? null) {
            $query->where('brand', $brand);
        }

        if ($request->filled('featured') && ($validated['featured'] ?? false)) {
            $query->where('is_featured', true);
        }

        $status = $validated['status'] ?? null;
        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'draft') {
            $query->where('is_active', false);
        } elseif ($status === 'out_of_stock') {
            $query->where(function ($q) {
                $q->where(fn ($sq) => $sq->where('kind', Product::KIND_STOCKED)->where('stock', '<=', 0))
                    ->orWhere(fn ($uq) => $uq->where('kind', Product::KIND_UNIT)->whereDoesntHave('units', fn ($u) => $u->where('status', ProductUnit::STATUS_AVAILABLE)));
            });
        }

        match ($validated['sort'] ?? 'name_asc') {
            'name_desc' => $query->orderByDesc('name'),
            'newest' => $query->orderByDesc('created_at'),
            'price_asc' => $query->orderByRaw('from_price asc nulls last'),
            'price_desc' => $query->orderByRaw('from_price desc nulls last'),
            default => $query->orderBy('name'),
        };

        $filterLowStock = ($validated['low_stock'] ?? false) || $status === 'low_stock';

        if ($filterLowStock) {
            $all = $query->get()->filter(function (Product $product) {
                $available = $product->isUnitKind()
                    ? (int) ($product->unit_available_count ?? 0)
                    : (int) $product->stock;

                return $available > 0 && $available <= (int) $product->low_stock_threshold;
            })->values();

            $perPage = (int) ($validated['per_page'] ?? 15);
            $page = max(1, (int) $request->integer('page', 1));
            $total = $all->count();
            $lastPage = max(1, (int) ceil($total / $perPage));
            $products = $all->slice(($page - 1) * $perPage, $perPage)->values();

            return response()->json([
                'data' => ProductResource::collection($products)->resolve(),
                'meta' => [
                    'total' => $total,
                    'per_page' => $perPage,
                    'current_page' => $page,
                    'last_page' => $lastPage,
                    'facets' => $this->inventoryFacets(),
                ],
            ]);
        }

        $paginator = $query->paginate($validated['per_page'] ?? 15)->withQueryString();

        return response()->json([
            'data' => ProductResource::collection($paginator->items())->resolve(),
            'meta' => [
                'total' => $paginator->total(),
                'per_page' => $paginator->perPage(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'facets' => $this->inventoryFacets(),
            ],
        ]);
    }

    /** @return array{brands: list<string>, categories: list<array{id: int, slug: string, name: string}>} */
    private function inventoryFacets(): array
    {
        $brands = Product::query()
            ->whereNotNull('brand')
            ->where('brand', '!=', '')
            ->distinct()
            ->orderBy('brand')
            ->pluck('brand')
            ->values()
            ->all();

        $categories = Category::query()
            ->ordered()
            ->get(['id', 'slug', 'name'])
            ->map(fn (Category $c) => ['id' => (int) $c->id, 'slug' => $c->slug, 'name' => $c->name])
            ->values()
            ->all();

        return [
            'brands' => $brands,
            'categories' => $categories,
        ];
    }

    /**
     * GET /api/inventory/categories
     *
     * List all categories for backoffice product creation.
     */
    public function categories(): JsonResponse
    {
        $categories = Category::query()->ordered()->get(['id', 'slug', 'name', 'description']);

        return response()->json([
            'data' => $categories,
        ]);
    }

    /**
     * POST /api/inventory
     *
     * Create a new product catalogue definition.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'brand' => ['required', 'string', 'max:80'],
            'kind' => ['required', 'in:unit,stocked'],
            'category_id' => ['required', 'exists:categories,id'],
            'price' => ['nullable', 'required_if:kind,stocked', 'integer', 'min:1'],
            'compare_at_price' => ['nullable', 'integer'],
            'opening_stock' => ['nullable', 'integer', 'min:0'],
            'warranty_months' => ['nullable', 'integer', 'min:0', 'max:60'],
            'low_stock_threshold' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'short_description' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'youtube_url' => ['nullable', 'string', 'max:255'],
            'properties' => ['nullable', 'array'],
            'properties.*' => ['string', 'max:50'],
            'processor' => ['nullable', 'string', 'max:150'],
            'ram_gb' => ['nullable', 'integer', 'min:1', 'max:512'],
            'storage_gb' => ['nullable', 'integer', 'min:1', 'max:16384'],
            'storage_type' => ['nullable', 'string', 'max:50'],
            'screen_size' => ['nullable', 'string', 'max:50'],
            'resolution' => ['nullable', 'string', 'max:80'],
            'graphics' => ['nullable', 'string', 'max:100'],
            'color' => ['nullable', 'string', 'max:50'],
            'highlights' => ['nullable', 'array'],
            'highlights.*' => ['string', 'max:255'],
            'images' => ['nullable', 'array'],
            'images.*' => ['string', 'max:2048'],
            'auto_enrich' => ['nullable', 'boolean'],
            'first_unit' => ['sometimes', 'required', 'prohibited_unless:kind,unit', 'array:sku,condition,price'],
            'first_unit.sku' => ['required_with:first_unit', 'string', 'max:64', 'unique:product_units,sku'],
            'first_unit.condition' => ['required_with:first_unit', 'in:new,open_box,foreign_used,refurbished'],
            'first_unit.price' => ['required_with:first_unit', 'integer', 'min:1', 'max:2147483647'],
        ]);

        if (! empty($validated['compare_at_price']) && ! empty($validated['price']) && $validated['compare_at_price'] <= $validated['price']) {
            throw ValidationException::withMessages([
                'compare_at_price' => ['The compare at price must be greater than the selling price.'],
            ]);
        }

        // Generate clean unique slug
        $baseSlug = Str::slug($validated['name']);
        $slug = $baseSlug;
        $counter = 1;
        while (Product::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$counter}";
            $counter++;
        }

        $isUnit = $validated['kind'] === Product::KIND_UNIT;

        $product = DB::transaction(function () use ($validated, $request, $slug, $isUnit) {
            $product = new Product([
                ...array_intersect_key($validated, array_flip([
                    'processor', 'ram_gb', 'storage_gb', 'storage_type', 'screen_size', 'resolution', 'graphics', 'color',
                ])),
                'slug' => $slug,
                'name' => $validated['name'],
                'brand' => $validated['brand'],
                'kind' => $validated['kind'],
                'category_id' => $validated['category_id'],
                'short_description' => $validated['short_description'] ?? null,
                'description' => $validated['description'] ?? null,
                'youtube_url' => $validated['youtube_url'] ?? null,
                'properties' => $validated['properties'] ?? null,
                'highlights' => $validated['highlights'] ?? null,
                'warranty_months' => $validated['warranty_months'] ?? ($isUnit ? 3 : 1),
                'low_stock_threshold' => $validated['low_stock_threshold'] ?? ($isUnit ? 2 : 5),
                'price' => $isUnit ? null : ($validated['price'] ?? null),
                'compare_at_price' => $isUnit ? null : ($validated['compare_at_price'] ?? null),
                'is_active' => true,
            ]);

            if (! $isUnit) {
                $product->forceFill(['stock' => 0]);
            }

            $product->save();

            if ($isUnit && ! empty($validated['first_unit'])) {
                $unit = $product->units()->create([
                    ...$validated['first_unit'],
                    'specs' => array_filter([
                        'cpu' => $product->processor,
                        'ram_gb' => $product->ram_gb,
                        'storage_gb' => $product->storage_gb,
                        'storage_type' => $product->storage_type,
                        'screen' => trim($product->screen_size.' '.$product->resolution),
                        'gpu' => $product->graphics,
                    ]),
                ]);
                $unit->recordEvent(UnitEvent::ACQUIRED, null, ProductUnit::STATUS_AVAILABLE, [
                    'user_id' => $request->user()->id,
                ]);
            }

            // Attach direct images if provided
            if (! empty($validated['images'])) {
                foreach ($validated['images'] as $idx => $img) {
                    if (! empty($img)) {
                        $product->images()->create([
                            'path' => $img,
                            'type' => 'official_stock',
                            'alt' => $product->name,
                            'position' => $idx + 1,
                        ]);
                    }
                }
            }

            // If stocked product with opening stock requested, record double-entry restock movement
            if (! $isUnit && ! empty($validated['opening_stock']) && $validated['opening_stock'] > 0) {
                $product->recordStockMovement([
                    'delta' => (int) $validated['opening_stock'],
                    'reason' => StockMovement::RESTOCK,
                    'note' => 'Initial stock intake on product creation.',
                    'user_id' => $request->user()->id,
                ]);
            }

            AuditLogger::log(
                action: 'product_created',
                description: "Created new product listing {$product->name} ({$product->kind})",
                auditable: $product,
                newValues: [
                    'name' => $product->name,
                    'brand' => $product->brand,
                    'kind' => $product->kind,
                    'category_id' => $product->category_id,
                ]
            );

            return $product;
        });

        // Auto-enrich with images and SEO if requested
        if (! empty($validated['auto_enrich'])) {
            app(ProductEnrichmentController::class)->applyAutoEnrichment($product);
        }

        return response()->json([
            'message' => 'Product created successfully.',
            'data' => (new ProductResource($product->fresh(['category', 'images'])))->resolve($request),
        ], 201);
    }

    /**
     * GET /api/inventory/{product:slug}
     *
     * Detail view of a single product with full images and category.
     */
    public function show(Request $request, Product $product): JsonResponse
    {
        $product->loadMissing(['category', 'images']);

        return response()->json([
            'data' => (new ProductResource($product))->resolve($request),
        ]);
    }

    /**
     * PATCH /api/inventory/{product:slug}
     *
     * Update product details, commercial copy, and highlights.
     */
    public function update(Request $request, Product $product): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'brand' => ['sometimes', 'string', 'max:80'],
            'category_id' => ['sometimes', 'exists:categories,id'],
            'price' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'compare_at_price' => ['sometimes', 'nullable', 'integer'],
            'warranty_months' => ['sometimes', 'integer', 'min:0', 'max:60'],
            'low_stock_threshold' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'short_description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string'],
            'youtube_url' => ['sometimes', 'nullable', 'string', 'max:255'],
            'properties' => ['sometimes', 'nullable', 'array'],
            'properties.*' => ['string', 'max:50'],
            'processor' => ['sometimes', 'nullable', 'string', 'max:150'],
            'ram_gb' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:512'],
            'storage_gb' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:16384'],
            'storage_type' => ['sometimes', 'nullable', 'string', 'max:50'],
            'screen_size' => ['sometimes', 'nullable', 'string', 'max:50'],
            'resolution' => ['sometimes', 'nullable', 'string', 'max:80'],
            'graphics' => ['sometimes', 'nullable', 'string', 'max:100'],
            'color' => ['sometimes', 'nullable', 'string', 'max:50'],
            'highlights' => ['sometimes', 'nullable', 'array'],
            'highlights.*' => ['string', 'max:255'],
            'is_active' => ['sometimes', 'boolean'],
            'is_featured' => ['sometimes', 'boolean'],
        ]);

        if (! empty($validated['compare_at_price']) && ! empty($validated['price'] ?? $product->price) && $validated['compare_at_price'] <= ($validated['price'] ?? $product->price)) {
            throw ValidationException::withMessages([
                'compare_at_price' => ['The compare at price must be greater than the selling price.'],
            ]);
        }

        // For unit kind, price must stay null
        if ($product->isUnitKind()) {
            unset($validated['price'], $validated['compare_at_price']);
        }

        $oldValues = $product->only(array_keys($validated));
        $product->update($validated);

        AuditLogger::log(
            action: 'product_updated',
            description: "Updated product listing {$product->name}",
            auditable: $product,
            oldValues: $oldValues,
            newValues: $validated
        );

        return response()->json([
            'message' => 'Product updated successfully.',
            'data' => (new ProductResource($product->fresh(['category', 'images'])))->resolve($request),
        ]);
    }

    /**
     * POST /api/inventory/{product:slug}/duplicate
     *
     * WooCommerce-style 1-click product clone. Starts as a draft so staff can
     * review pricing or add physical units before publishing.
     */
    public function duplicate(Request $request, Product $product): JsonResponse
    {
        $baseName = trim($product->name).' (Copy)';
        $baseSlug = Str::slug($baseName);
        $slug = $baseSlug;
        $counter = 1;
        while (Product::where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$counter}";
            $counter++;
        }

        $copy = new Product([
            'slug' => $slug,
            'name' => $baseName,
            'brand' => $product->brand,
            'kind' => $product->kind,
            'category_id' => $product->category_id,
            'short_description' => $product->short_description,
            'description' => $product->description,
            'youtube_url' => $product->youtube_url,
            'properties' => $product->properties,
            'highlights' => $product->highlights,
            'base_specs' => $product->base_specs,
            'processor' => $product->processor,
            'ram_gb' => $product->ram_gb,
            'storage_gb' => $product->storage_gb,
            'storage_type' => $product->storage_type,
            'screen_size' => $product->screen_size,
            'resolution' => $product->resolution,
            'graphics' => $product->graphics,
            'color' => $product->color,
            'warranty_months' => $product->warranty_months,
            'low_stock_threshold' => $product->low_stock_threshold,
            'price' => $product->isUnitKind() ? null : $product->price,
            'compare_at_price' => $product->isUnitKind() ? null : $product->compare_at_price,
            'is_active' => false,
            'is_featured' => false,
        ]);

        if (! $product->isUnitKind()) {
            $copy->forceFill(['stock' => 0]);
        }

        $copy->save();

        AuditLogger::log(
            action: 'product_duplicated',
            description: "Duplicated {$product->name} into {$copy->name}",
            auditable: $copy,
            newValues: ['source_slug' => $product->slug, 'slug' => $copy->slug],
        );

        return response()->json([
            'message' => 'Product duplicated as draft.',
            'data' => (new ProductResource($copy->fresh(['category', 'images'])))->resolve($request),
        ], 201);
    }

    /**
     * POST /api/inventory/bulk
     *
     * Bulk actions for selected products (publish, unpublish, feature, unfeature, delete).
     */
    public function bulk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'slugs' => ['required', 'array', 'min:1', 'max:100'],
            'slugs.*' => ['string', 'max:180'],
            'action' => ['required', 'in:publish,unpublish,feature,unfeature,delete'],
        ]);

        $products = Product::query()->whereIn('slug', $validated['slugs'])->get();
        $affected = 0;

        DB::transaction(function () use ($products, $validated, &$affected) {
            foreach ($products as $product) {
                match ($validated['action']) {
                    'publish' => $product->update(['is_active' => true]),
                    'unpublish' => $product->update(['is_active' => false]),
                    'feature' => $product->update(['is_featured' => true]),
                    'unfeature' => $product->update(['is_featured' => false]),
                    'delete' => $product->delete(),
                };
                $affected++;
            }
        });

        AuditLogger::log(
            action: 'product_bulk_'.$validated['action'],
            description: "Bulk {$validated['action']} on {$affected} product(s)",
            newValues: ['action' => $validated['action'], 'count' => $affected, 'slugs' => $validated['slugs']],
        );

        return response()->json([
            'message' => "Applied {$validated['action']} to {$affected} product(s).",
            'affected' => $affected,
        ]);
    }

    /**
     * GET /api/inventory/export
     *
     * Exports the inventory catalogue as a CSV file for Excel / accounting.
     */
    public function export(Request $request)
    {
        $products = Product::query()
            ->withAvailability()
            ->with(['category'])
            ->orderBy('name')
            ->get();

        $filename = 'gadgets-garden-inventory-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($products) {
            $out = fopen('php://output', 'w');
            fputcsv($out, [
                'Name', 'Slug', 'Brand', 'Category', 'Type', 'Available',
                'Price (NGN)', 'Compare At (NGN)', 'Active', 'Featured',
                'Processor', 'RAM (GB)', 'Storage (GB)', 'Screen Size', 'Warranty (Months)',
            ]);

            foreach ($products as $p) {
                $available = $p->isUnitKind() ? (int) ($p->unit_available_count ?? 0) : (int) $p->stock;
                $price = $p->isUnitKind() ? $p->from_price : $p->price;
                fputcsv($out, [
                    $p->name,
                    $p->slug,
                    $p->brand,
                    $p->category?->name ?? '',
                    $p->kind === Product::KIND_UNIT ? 'Serialised' : 'Quantity',
                    $available,
                    $price ?? '',
                    $p->compare_at_price ?? '',
                    $p->is_active ? 'Yes' : 'No',
                    $p->is_featured ? 'Yes' : 'No',
                    $p->processor ?? '',
                    $p->ram_gb ?? '',
                    $p->storage_gb ?? '',
                    $p->screen_size ?? '',
                    $p->warranty_months,
                ]);
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * POST /api/inventory/import
     *
     * Bulk-imports products from a CSV file (columns: name, brand, category, type, price, stock, processor, ram_gb, storage_gb, screen_size).
     */
    public function import(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:2048'],
        ]);

        $handle = fopen($request->file('file')->getRealPath(), 'r');
        if (! $handle) {
            return response()->json(['message' => 'Could not read CSV file.'], 422);
        }

        $rawHeader = fgetcsv($handle);
        if (! $rawHeader) {
            fclose($handle);

            return response()->json(['message' => 'CSV file is empty.'], 422);
        }

        $header = array_map(fn ($h) => strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $h))), $rawHeader);
        $categoriesBySlug = Category::all()->keyBy(fn ($c) => strtolower($c->slug));
        $categoriesByName = Category::all()->keyBy(fn ($c) => strtolower($c->name));
        $defaultCategory = Category::query()->ordered()->first();

        $imported = 0;
        $skipped = 0;
        $errors = [];
        $rowNum = 1;

        while (($row = fgetcsv($handle)) !== false) {
            $rowNum++;
            if (count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }

            $data = [];
            foreach ($header as $idx => $col) {
                $data[$col] = isset($row[$idx]) ? trim((string) $row[$idx]) : '';
            }

            $name = $data['name'] ?? '';
            $brand = $data['brand'] ?? '';
            if (! $name || ! $brand) {
                $skipped++;
                $errors[] = "Row {$rowNum}: missing name or brand.";

                continue;
            }

            $catKey = strtolower($data['category'] ?? '');
            $category = $categoriesBySlug[$catKey] ?? $categoriesByName[$catKey] ?? $defaultCategory;
            if (! $category) {
                $skipped++;
                $errors[] = "Row {$rowNum}: no category available.";

                continue;
            }

            $rawType = strtolower($data['type'] ?? $data['kind'] ?? 'unit');
            $kind = in_array($rawType, ['stocked', 'quantity', 'accessory'], true)
                ? Product::KIND_STOCKED
                : Product::KIND_UNIT;

            $price = isset($data['price']) && is_numeric(str_replace(',', '', $data['price']))
                ? (int) str_replace(',', '', $data['price'])
                : null;

            if ($kind === Product::KIND_STOCKED && (! $price || $price < 1)) {
                $skipped++;
                $errors[] = "Row {$rowNum} ({$name}): quantity products require a valid price.";

                continue;
            }

            $baseSlug = Str::slug($name);
            $slug = $baseSlug;
            $c = 1;
            while (Product::where('slug', $slug)->exists()) {
                $slug = "{$baseSlug}-{$c}";
                $c++;
            }

            $product = new Product([
                'slug' => $slug,
                'name' => $name,
                'brand' => $brand,
                'kind' => $kind,
                'category_id' => $category->id,
                'price' => $kind === Product::KIND_STOCKED ? $price : null,
                'processor' => ($data['processor'] ?? '') ?: null,
                'ram_gb' => is_numeric($data['ram_gb'] ?? '') ? (int) $data['ram_gb'] : null,
                'storage_gb' => is_numeric($data['storage_gb'] ?? '') ? (int) $data['storage_gb'] : null,
                'screen_size' => ($data['screen_size'] ?? '') ?: null,
                'warranty_months' => is_numeric($data['warranty_months'] ?? '') ? (int) $data['warranty_months'] : 3,
                'low_stock_threshold' => $kind === Product::KIND_UNIT ? 2 : 5,
                'is_active' => true,
            ]);

            if ($kind === Product::KIND_STOCKED) {
                $product->forceFill(['stock' => 0]);
            }

            $product->save();

            $openingStock = is_numeric($data['stock'] ?? '') ? (int) $data['stock'] : 0;
            if ($kind === Product::KIND_STOCKED && $openingStock > 0) {
                $product->recordStockMovement([
                    'delta' => $openingStock,
                    'reason' => StockMovement::RESTOCK,
                    'note' => 'Imported via CSV bulk upload.',
                    'user_id' => $request->user()->id,
                ]);
            }

            $imported++;
        }

        fclose($handle);

        AuditLogger::log(
            action: 'product_csv_imported',
            description: "Imported {$imported} product(s) via CSV ({$skipped} skipped)",
            newValues: ['imported' => $imported, 'skipped' => $skipped],
        );

        return response()->json([
            'message' => "Imported {$imported} product(s)".($skipped ? " ({$skipped} skipped)." : '.'),
            'imported' => $imported,
            'skipped' => $skipped,
            'errors' => array_slice($errors, 0, 10),
        ]);
    }

    /**
     * DELETE /api/inventory/{product:slug}
     *
     * Soft delete a product catalogue listing and remove unsold inventory units.
     */
    public function destroy(Request $request, Product $product): JsonResponse
    {
        $hasReserved = $product->units()->where('status', ProductUnit::STATUS_RESERVED)->exists();
        if ($hasReserved) {
            throw ValidationException::withMessages([
                'product' => ['This product has units currently reserved in active orders and cannot be deleted.'],
            ]);
        }

        $productName = $product->name;
        $productSlug = $product->slug;

        DB::transaction(function () use ($product, $productName, $productSlug) {
            // Clean up available, faulty, or returned machines that haven't been sold
            $product->units()->whereIn('status', [
                ProductUnit::STATUS_AVAILABLE,
                ProductUnit::STATUS_FAULTY,
                ProductUnit::STATUS_RETURNED,
            ])->delete();

            // Soft delete product listing
            $product->delete();

            AuditLogger::log(
                action: 'product_deleted',
                description: "Deleted product listing {$productName} ({$productSlug})",
                auditable: $product,
                oldValues: [
                    'name' => $productName,
                    'slug' => $productSlug,
                    'brand' => $product->brand,
                    'kind' => $product->kind,
                ]
            );
        });

        return response()->json([
            'message' => "Product '{$productName}' deleted successfully.",
        ]);
    }

    /**
     * GET /api/inventory/{product:slug}/units
     *
     * Every machine under a listing, whatever its state — available, reserved,
     * sold, faulty. Staff answering "where did that ThinkPad go" need the sold
     * ones as much as the live ones.
     */
    public function units(Request $request, Product $product): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'in:available,reserved,sold,returned,faulty'],
        ]);

        $units = $product->units()
            ->when($validated['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->orderByRaw("array_position(array['available','reserved','faulty','returned','sold'], status)")
            ->orderBy('price')
            ->get();

        return response()->json([
            'data' => $units
                ->map(fn (ProductUnit $unit) => (new ProductUnitResource($unit))->forStaff()->resolve($request))
                ->all(),
            'meta' => [
                'total' => $units->count(),
                'available' => $units->where('status', ProductUnit::STATUS_AVAILABLE)->count(),
            ],
        ]);
    }

    /**
     * POST /api/inventory/{product:slug}/units    — BULK INTAKE
     *
     * A shipment arrives as a box of machines, not one at a time. This takes the
     * whole batch in a single transaction: either the intake is recorded or none
     * of it is, so a half-entered shipment cannot leave the shelf disagreeing
     * with the database.
     */
    public function storeUnits(Request $request, Product $product): JsonResponse
    {
        if (! $product->isUnitKind()) {
            throw ValidationException::withMessages([
                'product' => ['This listing tracks quantity, not individual machines.'],
            ]);
        }

        $validated = $request->validate([
            'units' => ['required', 'array', 'min:1', 'max:50'],
            'units.*.sku' => ['required', 'string', 'max:64', 'distinct', 'unique:product_units,sku'],
            'units.*.serial' => ['nullable', 'string', 'max:120'],
            'units.*.imei' => ['nullable', 'string', 'max:32'],
            'units.*.condition' => ['required', 'in:new,open_box,foreign_used,refurbished'],
            'units.*.grade' => ['nullable', 'in:A,B,C'],
            'units.*.price' => ['required', 'integer', 'min:1'],
            'units.*.cost' => ['nullable', 'integer', 'min:0'],
            'units.*.note' => ['nullable', 'string', 'max:500'],
            'units.*.specs' => ['nullable', 'array'],
            'units.*.specs.cpu' => ['nullable', 'string', 'max:120'],
            'units.*.specs.ram_gb' => ['nullable', 'integer', 'min:1', 'max:512'],
            'units.*.specs.storage_gb' => ['nullable', 'integer', 'min:1', 'max:16384'],
            'units.*.specs.storage_type' => ['nullable', 'string', 'max:20'],
            'units.*.specs.screen' => ['nullable', 'string', 'max:60'],
            'units.*.specs.gpu' => ['nullable', 'string', 'max:120'],
            'units.*.specs.battery_health' => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        $created = DB::transaction(function () use ($product, $validated, $request) {
            return collect($validated['units'])->map(function (array $row) use ($product, $request) {
                $unit = $product->units()->create($row);

                // The ledger is complete from the machine's first moment.
                $unit->recordEvent(
                    UnitEvent::ACQUIRED,
                    null,
                    ProductUnit::STATUS_AVAILABLE,
                    ['user_id' => $request->user()->id, 'note' => $row['note'] ?? null],
                );

                return $unit;
            });
        });

        return response()->json([
            'data' => $created
                ->map(fn (ProductUnit $unit) => (new ProductUnitResource($unit))->forStaff()->resolve($request))
                ->all(),
            'meta' => ['created' => $created->count()],
        ], 201);
    }

    /**
     * PATCH /api/inventory/units/{unit:sku}
     *
     * Correcting what a machine IS — its specs, grade, price, note. Its STATUS
     * is not editable here: available/reserved/sold are consequences of orders
     * and of `markSold`/`releaseReservation`, and letting a form set them
     * directly is how a sold laptop ends up back on the shelf.
     */
    public function updateUnit(Request $request, ProductUnit $unit): JsonResponse
    {
        $validated = $request->validate([
            'price' => ['sometimes', 'integer', 'min:1'],
            'cost' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'grade' => ['sometimes', 'nullable', 'in:A,B,C'],
            'condition' => ['sometimes', 'in:new,open_box,foreign_used,refurbished'],
            'serial' => ['sometimes', 'nullable', 'string', 'max:120'],
            'imei' => ['sometimes', 'nullable', 'string', 'max:32'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
            'specs' => ['sometimes', 'array'],
        ]);

        if ($unit->status === ProductUnit::STATUS_SOLD) {
            // A sold machine's record is evidence of what was sold. Editing it
            // would rewrite what a customer bought.
            throw ValidationException::withMessages([
                'unit' => ['This machine has been sold and can no longer be edited.'],
            ]);
        }

        $unit->update($validated);

        $unit->recordEvent(
            UnitEvent::CORRECTED,
            $unit->status,
            $unit->status,
            [
                'user_id' => $request->user()->id,
                'note' => 'Edited: '.implode(', ', array_keys($validated)),
            ],
        );

        return response()->json([
            'data' => (new ProductUnitResource($unit->fresh()))->forStaff()->resolve($request),
        ]);
    }

    /**
     * DELETE /api/inventory/units/{unit:sku}
     *
     * Delete an individual machine unit (if not already sold or reserved).
     */
    public function destroyUnit(Request $request, ProductUnit $unit): JsonResponse
    {
        if ($unit->status === ProductUnit::STATUS_SOLD) {
            throw ValidationException::withMessages([
                'unit' => ['This machine has already been sold and cannot be deleted.'],
            ]);
        }

        if ($unit->status === ProductUnit::STATUS_RESERVED) {
            throw ValidationException::withMessages([
                'unit' => ['This machine is currently reserved in an active order and cannot be deleted.'],
            ]);
        }

        $sku = $unit->sku;
        $product = $unit->product;

        DB::transaction(function () use ($unit, $sku, $product) {
            AuditLogger::log(
                action: 'unit_deleted',
                description: "Deleted machine unit {$sku} from product {$product?->name}",
                auditable: $unit,
                oldValues: [
                    'sku' => $sku,
                    'serial' => $unit->serial,
                    'status' => $unit->status,
                    'price' => $unit->price,
                ]
            );

            $unit->delete();
        });

        return response()->json([
            'message' => "Machine unit '{$sku}' deleted successfully.",
        ]);
    }

    /**
     * POST /api/inventory/{product:slug}/stock-movements
     *
     * The ONLY way quantity stock changes. Accepts either a signed `delta` (a
     * delivery, a breakage) or an absolute `stock` (a physical count), never
     * both — a stock-take is recorded as the delta it implies, so the ledger
     * stays continuous.
     */
    public function storeMovement(Request $request, Product $product): JsonResponse
    {
        $validated = $request->validate([
            'delta' => ['nullable', 'integer'],
            'stock' => ['nullable', 'integer', 'min:0'],
            'reason' => ['required', 'in:restock,sale,return,damage,correction'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $hasDelta = array_key_exists('delta', $validated) && $validated['delta'] !== null;
        $hasAbsolute = array_key_exists('stock', $validated) && $validated['stock'] !== null;

        if ($hasDelta === $hasAbsolute) {
            throw ValidationException::withMessages([
                'delta' => ['Give either a change (+/-) or a counted total, not both.'],
            ]);
        }

        /*
         | Reasons are DIRECTIONAL and the sign is checked against them here, at
         | the boundary: `restock`/`return` add, `sale`/`damage` remove,
         | `correction` may go either way. A "restock: -4" is a typo, not a
         | restock, and catching it here keeps the ledger readable as a story.
         */
        if ($hasDelta && ! StockMovement::signMatchesReason($validated['delta'], $validated['reason'])) {
            throw ValidationException::withMessages([
                'reason' => ["A {$validated['reason']} cannot change stock in that direction."],
            ]);
        }

        try {
            $movement = $product->recordStockMovement([
                ...($hasDelta ? ['delta' => $validated['delta']] : ['stock' => $validated['stock']]),
                'reason' => $validated['reason'],
                'note' => $validated['note'] ?? null,
                'user_id' => $request->user()->id,
            ]);
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['delta' => [$e->getMessage()]]);
        }

        return response()->json([
            'data' => [
                'id' => (string) $movement->id,
                'delta' => (int) $movement->delta,
                'stock_before' => (int) $movement->stock_before,
                'stock_after' => (int) $movement->stock_after,
                'reason' => $movement->reason,
                'note' => $movement->note,
                'created_at' => $movement->created_at?->toIso8601String(),
            ],
        ], 201);
    }

    /**
     * GET /api/inventory/movements  ?product=
     *
     * The ledger. Append-only, newest first — "who took twelve chargers off the
     * shelf, and why".
     */
    public function movements(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'product' => ['nullable', 'string', 'exists:products,slug'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        /*
         | Ordered by id as the tiebreak, not by timestamp alone.
         |
         | Two movements recorded in the same second — a stock-take entered
         | quickly, or a paid order moving several lines — otherwise come back in
         | arbitrary order, and a ledger that lists its own entries out of
         | sequence is worse than useless. The table is append-only, so a
         | descending id IS newest-first and is total.
         */
        $query = StockMovement::query()
            ->with(['product:id,slug,name', 'user:id,name'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($slug = $validated['product'] ?? null) {
            $query->whereHas('product', fn ($q) => $q->where('slug', $slug));
        }

        $paginator = $query->paginate($validated['per_page'] ?? 50)->withQueryString();

        return response()->json([
            'data' => collect($paginator->items())->map(fn (StockMovement $movement) => [
                'id' => (string) $movement->id,
                'product' => $movement->product?->name,
                'product_slug' => $movement->product?->slug,
                'delta' => (int) $movement->delta,
                'stock_before' => (int) $movement->stock_before,
                'stock_after' => (int) $movement->stock_after,
                'reason' => $movement->reason,
                'note' => $movement->note,
                'order_reference' => $movement->order_reference,
                // Null means the shop did it — a paid order moving its own stock.
                'user' => $movement->user?->name,
                'created_at' => $movement->created_at?->toIso8601String(),
            ])->all(),
            'meta' => [
                'total' => $paginator->total(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
            ],
        ]);
    }
}
