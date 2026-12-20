import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";

import { ManualOrderDialog } from "@/components/orders/manual-order-dialog";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrdersSearch } from "@/components/orders/orders-search";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/server/api";
import { naira, shortDateTime } from "@/lib/format";
import type { Paginated, StaffOrder } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Orders · Gadgets Garden" };

const TABS = [
  { value: "open", label: "To fulfil" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "pending_payment", label: "Awaiting payment" },
  { value: "", label: "All" },
] as const;

export default async function OrdersPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // `searchParams` is a Promise in Next 16 — synchronous access was removed.
  const params = await props.searchParams;
  const status = typeof params.status === "string" ? params.status : "open";
  const search = typeof params.search === "string" ? params.search : "";
  const page = Math.max(1, Number(params.page) || 1);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Live queue of customer orders, in-store sales, and fulfillment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href="/admin/api/orders/export" download>
              <Download className="size-4" />
              Export CSV
            </a>
          </Button>
          <ManualOrderDialog />
        </div>
      </div>

      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <OrderQueue status={status} search={search} page={page} />
      </Suspense>
    </div>
  );
}

async function OrderQueue({
  status,
  search,
  page,
}: {
  status: string;
  search: string;
  page: number;
}) {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (search) query.set("search", search);
  query.set("page", String(page));

  const { data, meta } = await api<Paginated<StaffOrder>>(
    `/orders${query.toString() ? `?${query}` : ""}`,
  );

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "To fulfil", value: meta.counts?.open ?? 0, href: "/orders?status=open", accent: "text-primary" },
          { label: "Awaiting payment", value: meta.counts?.pending_payment ?? 0, href: "/orders?status=pending_payment", accent: "text-[#89662e]" },
          { label: "Shipped", value: meta.counts?.shipped ?? 0, href: "/orders?status=shipped", accent: "text-foreground" },
          { label: "Delivered", value: meta.counts?.delivered ?? 0, href: "/orders?status=delivered", accent: "text-emerald-700" },
        ].map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-xl border bg-card px-4 py-3.5 transition-colors hover:border-[#8e9e8c]"
          >
            <p className="text-muted-foreground text-xs font-medium">{stat.label}</p>
            <p className={cn("gg-numeric mt-1 text-2xl font-semibold tracking-tight", stat.accent)}>
              {stat.value}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b pb-2">
        <nav className="flex flex-wrap gap-1">
          {TABS.map((tab) => {
            const active = status === tab.value;
            const count = tab.value ? meta.counts?.[tab.value] : undefined;

            return (
              <Link
                key={tab.value || "all"}
                href={tab.value ? `/orders?status=${tab.value}` : "/orders?status="}
                className={cn(
                  "-mb-2.5 border-b-2 px-3 py-2 text-sm transition-colors",
                  active
                    ? "border-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {tab.label}
                {count !== undefined && count > 0 && (
                  <span className="text-muted-foreground gg-numeric ml-1.5 text-xs">
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <OrdersSearch defaultValue={search} />
      </div>

      {data.length === 0 ? (
        <div className="mt-6 rounded-xl border bg-card py-16 text-center text-sm text-muted-foreground">
          No orders in this queue.
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border bg-card shadow-2xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b bg-muted/40 text-left">
                <th className="px-4 py-2.5 font-medium">Reference</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Items</th>
                <th className="px-4 py-2.5 font-medium">Placed</th>
                <th className="px-4 py-2.5 text-right font-medium">Total</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.map((order) => (
                <tr key={order.id} className="hover:bg-accent/40 transition-colors">
                  <td className="px-4 py-3">
                    <Link
                      href={`/orders/${order.reference}`}
                      className="gg-numeric font-medium text-primary hover:underline"
                    >
                      {order.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{order.contact_name}</div>
                    <div className="text-muted-foreground text-xs">
                      {order.contact_phone}
                    </div>
                  </td>
                  <td className="text-muted-foreground px-4 py-3">
                    {order.items?.length ?? 0}
                  </td>
                  <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">
                    {shortDateTime(order.placed_at)}
                  </td>
                  <td className="gg-numeric px-4 py-3 text-right font-medium">
                    {naira(order.total)}
                  </td>
                  <td className="px-4 py-3">
                    <OrderStatusBadge status={order.status} />
                    {order.needs_deposit_review && <p className="mt-1 text-xs font-medium text-amber-800">Overdue deposit · review required</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta.total > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="gg-numeric">
            Showing page <strong className="text-foreground">{meta.current_page}</strong> of{" "}
            <strong className="text-foreground">{meta.last_page}</strong> ({meta.total} orders)
          </span>
          <div className="flex items-center gap-1.5">
            {meta.current_page > 1 && (
              <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" asChild>
                <Link
                  href={`/orders?${new URLSearchParams({
                    ...(status ? { status } : {}),
                    ...(search ? { search } : {}),
                    page: String(meta.current_page - 1),
                  }).toString()}`}
                >
                  <ChevronLeft className="size-3.5" />
                  Previous
                </Link>
              </Button>
            )}
            {meta.current_page < meta.last_page && (
              <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" asChild>
                <Link
                  href={`/orders?${new URLSearchParams({
                    ...(status ? { status } : {}),
                    ...(search ? { search } : {}),
                    page: String(meta.current_page + 1),
                  }).toString()}`}
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
