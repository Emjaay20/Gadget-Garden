<?php

namespace App\Http\Controllers\Backoffice;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    private const PAID_STATUSES = [
        Order::PAID,
        Order::PROCESSING,
        Order::SHIPPED,
        Order::DELIVERED,
    ];

    /**
     * GET /api/customers?search=&repeat=&page=&per_page=
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'repeat' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Customer::query()
            ->withCount('orders')
            ->withCount(['orders as paid_orders_count' => fn ($q) => $q->whereIn('status', self::PAID_STATUSES)])
            ->withSum(['orders as total_spent' => fn ($q) => $q->whereIn('status', self::PAID_STATUSES)], 'total')
            ->withMax('orders as last_order_at', 'placed_at');

        if ($search = $validated['search'] ?? null) {
            $term = '%'.str_replace('%', '\%', $search).'%';
            $query->where(function ($q) use ($term) {
                $q->where('name', 'ilike', $term)
                    ->orWhere('email', 'ilike', $term)
                    ->orWhere('phone', 'ilike', $term);
            });
        }

        if ($validated['repeat'] ?? false) {
            $query->has('orders', '>=', 2);
        }

        $query->orderByRaw('last_order_at desc nulls last')->orderByDesc('created_at');

        $paginator = $query->paginate($validated['per_page'] ?? 20)->withQueryString();

        $rows = collect($paginator->items())->map(fn (Customer $c) => [
            'id' => (string) $c->id,
            'name' => $c->name,
            'email' => $c->email,
            'phone' => $c->phone,
            'source' => $c->source,
            'orders_count' => (int) ($c->orders_count ?? 0),
            'paid_orders_count' => (int) ($c->paid_orders_count ?? 0),
            'total_spent' => (int) ($c->total_spent ?? 0),
            'last_order_at' => $c->last_order_at,
            'created_at' => optional($c->created_at)->toIso8601String(),
        ])->values();

        $totalCustomers = Customer::count();
        $repeatBuyers = Customer::has('orders', '>=', 2)->count();
        $totalLifetimeSpend = (int) Order::whereIn('status', self::PAID_STATUSES)->sum('total');

        return response()->json([
            'data' => $rows,
            'meta' => [
                'total' => $paginator->total(),
                'per_page' => $paginator->perPage(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'summary' => [
                    'total_customers' => $totalCustomers,
                    'repeat_buyers' => $repeatBuyers,
                    'total_lifetime_spend' => $totalLifetimeSpend,
                ],
            ],
        ]);
    }

    /**
     * GET /api/customers/{customer}
     */
    public function show(Customer $customer): JsonResponse
    {
        $orders = $customer->orders()
            ->withCount('items')
            ->limit(20)
            ->get()
            ->map(fn (Order $o) => [
                'id' => (string) $o->id,
                'reference' => $o->reference,
                'status' => $o->status,
                'total' => (int) $o->total,
                'items_count' => (int) ($o->items_count ?? 0),
                'placed_at' => optional($o->placed_at)->toIso8601String(),
                'paid_at' => optional($o->paid_at)->toIso8601String(),
            ]);

        return response()->json([
            'data' => [
                'id' => (string) $customer->id,
                'name' => $customer->name,
                'email' => $customer->email,
                'phone' => $customer->phone,
                'source' => $customer->source,
                'note' => $customer->note,
                'created_at' => optional($customer->created_at)->toIso8601String(),
                'orders' => $orders,
            ],
        ]);
    }
}
