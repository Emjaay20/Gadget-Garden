import type { Metadata } from "next";
import { Suspense } from "react";
import { Download } from "lucide-react";

import { AddProductDialog } from "@/components/inventory/add-product-dialog";
import { CsvImportDialog } from "@/components/inventory/csv-import-dialog";
import { InventorySearch } from "@/components/inventory/inventory-search";
import { InventoryTableClient } from "@/components/inventory/inventory-table-client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/server/api";
import type { Paginated, Product } from "@/lib/types";

export const metadata: Metadata = { title: "Inventory · Gadgets Garden" };

export default async function InventoryPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.searchParams;
  const search = typeof params.search === "string" ? params.search : "";
  const category = typeof params.category === "string" ? params.category : "";
  const brand = typeof params.brand === "string" ? params.brand : "";
  const kind = typeof params.kind === "string" ? params.kind : "";
  const lowStock = params.low_stock === "1";
  const status =
    typeof params.status === "string"
      ? params.status
      : lowStock
        ? "low_stock"
        : "";
  const featured = params.featured === "1";
  const sort = typeof params.sort === "string" ? params.sort : "name_asc";
  const page = Math.max(1, Number(params.page) || 1);
  const perPage = Math.min(100, Math.max(1, Number(params.per_page) || 15));

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventory</h1>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Manage product models, serialised laptops, pricing, and bulk catalogue actions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href="/admin/api/inventory/export" download>
              <Download className="size-4" />
              Export CSV
            </a>
          </Button>
          <CsvImportDialog />
          <AddProductDialog />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <InventorySearch defaultValue={search} />
      </div>

      <Suspense fallback={<Skeleton className="mt-5 h-96 rounded-xl" />}>
        <ProductTable
          filters={{
            search,
            category,
            brand,
            kind,
            status,
            featured,
            sort,
            page,
            perPage,
          }}
        />
      </Suspense>
    </div>
  );
}

async function ProductTable({
  filters,
}: {
  filters: {
    search: string;
    category: string;
    brand: string;
    kind: string;
    status: string;
    featured: boolean;
    sort: string;
    page: number;
    perPage: number;
  };
}) {
  const query = new URLSearchParams();
  if (filters.search) query.set("search", filters.search);
  if (filters.category) query.set("category", filters.category);
  if (filters.brand) query.set("brand", filters.brand);
  if (filters.kind) query.set("kind", filters.kind);
  if (filters.status) query.set("status", filters.status);
  if (filters.featured) query.set("featured", "1");
  if (filters.sort) query.set("sort", filters.sort);
  query.set("page", String(filters.page));
  query.set("per_page", String(filters.perPage));

  const { data, meta } = await api<Paginated<Product>>(
    `/inventory?${query.toString()}`,
  );

  const totalUnits = data.reduce((sum, p) => sum + (p.available_count ?? 0), 0);
  const lowStockCount = data.filter((p) => p.is_low_stock).length;

  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card px-4 py-3.5">
          <p className="text-muted-foreground text-xs font-medium">
            Matching listings
          </p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-foreground">
            {meta.total}
          </p>
        </div>
        <div className="rounded-xl border bg-card px-4 py-3.5">
          <p className="text-muted-foreground text-xs font-medium">
            Available on page
          </p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-primary">
            {totalUnits}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border bg-card px-4 py-3.5 sm:col-span-1">
          <p className="text-muted-foreground text-xs font-medium">
            Running low (page)
          </p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-[#89662e]">
            {lowStockCount}
          </p>
        </div>
      </div>

      <InventoryTableClient
        products={data}
        meta={{
          total: meta.total,
          per_page: meta.per_page ?? filters.perPage,
          current_page: meta.current_page,
          last_page: meta.last_page,
          facets: meta.facets,
        }}
        filters={{
          search: filters.search,
          category: filters.category,
          brand: filters.brand,
          kind: filters.kind,
          status: filters.status,
          featured: filters.featured,
          sort: filters.sort,
          perPage: filters.perPage,
        }}
      />
    </>
  );
}
