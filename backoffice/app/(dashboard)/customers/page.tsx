import type { Metadata } from "next";
import { Suspense } from "react";

import {
  CustomersClient,
  type CustomerRow,
} from "@/components/customers/customers-client";
import { Skeleton } from "@/components/ui/skeleton";
import { naira } from "@/lib/format";
import { api } from "@/lib/server/api";

export const metadata: Metadata = { title: "Customers · Gadgets Garden" };

type CustomersResponse = {
  data: CustomerRow[];
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
    summary?: {
      total_customers: number;
      repeat_buyers: number;
      total_lifetime_spend: number;
    };
  };
};

export default async function CustomersPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.searchParams;
  const search = typeof params.search === "string" ? params.search : "";
  const repeat = params.repeat === "1";
  const page = Math.max(1, Number(params.page) || 1);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
        <p className="text-muted-foreground mt-0.5 text-sm">
          Track repeat buyers, lifetime spend, order history, and follow up on WhatsApp.
        </p>
      </div>

      <Suspense fallback={<Skeleton className="mt-6 h-96 rounded-xl" />}>
        <CustomersDirectory search={search} repeat={repeat} page={page} />
      </Suspense>
    </div>
  );
}

async function CustomersDirectory({
  search,
  repeat,
  page,
}: {
  search: string;
  repeat: boolean;
  page: number;
}) {
  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (repeat) query.set("repeat", "1");
  query.set("page", String(page));

  const { data, meta } = await api<CustomersResponse>(
    `/customers?${query.toString()}`,
  );

  const summary = meta.summary ?? {
    total_customers: meta.total,
    repeat_buyers: 0,
    total_lifetime_spend: 0,
  };

  return (
    <>
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card px-4 py-3.5">
          <p className="text-muted-foreground text-xs font-medium">Total customers</p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-foreground">
            {summary.total_customers}
          </p>
        </div>
        <div className="rounded-xl border bg-card px-4 py-3.5">
          <p className="text-muted-foreground text-xs font-medium">Repeat buyers (2+ orders)</p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-[#89662e]">
            {summary.repeat_buyers}
          </p>
        </div>
        <div className="rounded-xl border bg-card px-4 py-3.5">
          <p className="text-muted-foreground text-xs font-medium">Total paid spend</p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-primary">
            {naira(summary.total_lifetime_spend)}
          </p>
        </div>
      </div>

      <CustomersClient
        customers={data}
        meta={meta}
        filters={{ search, repeat }}
      />
    </>
  );
}
