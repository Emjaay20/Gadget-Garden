"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Loader2,
  MessageCircle,
  Repeat,
  Search,
  X,
} from "lucide-react";

import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { naira, shortDateTime } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export type CustomerRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  source: string | null;
  orders_count: number;
  paid_orders_count: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string | null;
};

type CustomerOrderItem = {
  id: string;
  reference: string;
  status: OrderStatus;
  total: number;
  items_count: number;
  placed_at: string | null;
  paid_at: string | null;
};

type Props = {
  customers: CustomerRow[];
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
  };
  filters: {
    search: string;
    repeat: boolean;
  };
};

function whatsappLink(phone: string | null, name: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^0-9]/g, "");
  if (!digits) return null;
  if (digits.startsWith("0") && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  }
  const msg = encodeURIComponent(
    `Hello ${name}, this is Gadgets Garden (Computer Village, Ikeja). Just checking in on your laptop and letting you know we're here if you need anything!`,
  );
  return `https://wa.me/${digits}?text=${msg}`;
}

export function CustomersClient({ customers, meta, filters }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const [searchText, setSearchText] = useState(filters.search);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [ordersCache, setOrdersCache] = useState<Record<string, CustomerOrderItem[]>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);

  function updateQuery(patch: Record<string, string | null>, resetPage = true) {
    const params = new URLSearchParams(searchParams.toString());
    if (resetPage) params.delete("page");
    for (const [k, v] of Object.entries(patch)) {
      if (!v) params.delete(k);
      else params.set(k, v);
    }
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/customers?${qs}` : "/customers");
    });
  }

  async function toggleHistory(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (ordersCache[id]) return;

    setLoadingId(id);
    try {
      const res = await fetch(`/admin/api/customers/${encodeURIComponent(id)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.data?.orders)) {
        setOrdersCache((prev) => ({ ...prev, [id]: json.data.orders }));
      }
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 shadow-2xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateQuery({ search: searchText.trim() || null });
          }}
          className="relative flex flex-1 min-w-60 max-w-md items-center"
        >
          <Search className="text-muted-foreground pointer-events-none absolute left-2.5 size-3.5" />
          <Input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search customer name, phone, or email…"
            className="h-8 bg-background pl-8 pr-8 text-xs"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => {
                setSearchText("");
                updateQuery({ search: null });
              }}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground absolute right-2"
            >
              <X className="size-3.5" />
            </button>
          )}
        </form>

        <Button
          type="button"
          size="sm"
          variant={filters.repeat ? "default" : "outline"}
          className="h-8 gap-1.5 rounded-lg text-xs font-medium"
          onClick={() => updateQuery({ repeat: filters.repeat ? null : "1" })}
        >
          <Repeat className="size-3.5" />
          Repeat buyers (2+)
        </Button>
      </div>

      {customers.length === 0 ? (
        <div className="rounded-xl border bg-card py-16 text-center text-sm text-muted-foreground">
          {filters.search || filters.repeat
            ? "No customers match your filters."
            : "No customers yet. Buyers appear automatically when they place an order or register."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-2xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b bg-muted/40 text-left">
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-3 py-2.5 font-medium">Contact</th>
                <th className="px-3 py-2.5 text-right font-medium">Orders</th>
                <th className="px-3 py-2.5 text-right font-medium">Lifetime spend</th>
                <th className="px-3 py-2.5 font-medium">Last order</th>
                <th className="px-4 py-2.5 text-right font-medium">Follow-up</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {customers.map((c) => {
                const wa = whatsappLink(c.phone, c.name);
                const isExpanded = expandedId === c.id;
                const orders = ordersCache[c.id];
                const isLoading = loadingId === c.id;

                return (
                  <Fragment key={c.id}>
                    <tr className="hover:bg-accent/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">{c.name}</span>
                          {c.orders_count >= 2 && (
                            <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Repeat
                            </span>
                          )}
                        </div>
                        {c.email && (
                          <div className="text-muted-foreground text-xs">{c.email}</div>
                        )}
                      </td>
                      <td className="gg-numeric px-3 py-3 text-xs text-muted-foreground">
                        {c.phone || "—"}
                      </td>
                      <td className="gg-numeric px-3 py-3 text-right font-medium">
                        {c.orders_count}
                        {c.paid_orders_count > 0 && c.paid_orders_count < c.orders_count && (
                          <span className="text-muted-foreground block text-[10px] font-normal">
                            {c.paid_orders_count} paid
                          </span>
                        )}
                      </td>
                      <td className="gg-numeric px-3 py-3 text-right font-semibold text-primary">
                        {naira(c.total_spent)}
                      </td>
                      <td className="text-muted-foreground px-3 py-3 text-xs whitespace-nowrap">
                        {c.last_order_at ? shortDateTime(c.last_order_at) : "No orders"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {wa && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2.5 text-xs text-emerald-800 hover:bg-emerald-500/10"
                              asChild
                            >
                              <a href={wa} target="_blank" rel="noopener noreferrer">
                                <MessageCircle className="size-3.5" />
                                WhatsApp
                              </a>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 px-2 text-xs"
                            onClick={() => toggleHistory(c.id)}
                          >
                            History
                            {isExpanded ? (
                              <ChevronUp className="size-3.5" />
                            ) : (
                              <ChevronDown className="size-3.5" />
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-muted/30">
                        <td colSpan={6} className="px-4 py-4">
                          {isLoading ? (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Loader2 className="size-3.5 animate-spin" />
                              Loading order history…
                            </div>
                          ) : !orders || orders.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              No orders recorded for this customer yet.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Order history ({orders.length})
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {orders.map((order) => (
                                  <Link
                                    key={order.id}
                                    href={`/orders/${order.reference}`}
                                    className="flex items-center justify-between gap-2 rounded-lg border bg-card p-3 text-xs transition-colors hover:border-primary/40"
                                  >
                                    <div>
                                      <p className="gg-numeric font-semibold text-primary">
                                        {order.reference}
                                      </p>
                                      <p className="text-muted-foreground mt-0.5 text-[11px]">
                                        {order.placed_at ? shortDateTime(order.placed_at) : "—"} ·{" "}
                                        {order.items_count} item(s)
                                      </p>
                                    </div>
                                    <div className="text-right">
                                      <p className="gg-numeric font-semibold">
                                        {naira(order.total)}
                                      </p>
                                      <div className="mt-1">
                                        <OrderStatusBadge status={order.status} />
                                      </div>
                                    </div>
                                  </Link>
                                ))}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {meta.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="gg-numeric">
            Page <strong className="text-foreground">{meta.current_page}</strong> of{" "}
            <strong className="text-foreground">{meta.last_page}</strong> ({meta.total} customers)
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn("h-8 gap-1 text-xs")}
              disabled={meta.current_page <= 1}
              onClick={() => updateQuery({ page: String(meta.current_page - 1) }, false)}
            >
              <ChevronLeft className="size-3.5" />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={meta.current_page >= meta.last_page}
              onClick={() => updateQuery({ page: String(meta.current_page + 1) }, false)}
            >
              Next
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
