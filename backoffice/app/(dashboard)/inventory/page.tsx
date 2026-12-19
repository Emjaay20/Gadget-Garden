import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, ImageOff } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { AddProductDialog } from "@/components/inventory/add-product-dialog";
import { DeleteProductDialog } from "@/components/inventory/delete-product-dialog";
import { InventorySearch } from "@/components/inventory/inventory-search";
import { api } from "@/lib/server/api";
import { naira, specSummary } from "@/lib/format";
import type { Paginated, Product } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inventory · Gadgets Garden" };

export default async function InventoryPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.searchParams;
  const lowStock = params.low_stock === "1";
  const search = typeof params.search === "string" ? params.search : "";

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventory</h1>
          <p className="text-muted-foreground text-xs mt-0.5">
            Manage product models, machine unit shipments, and accessory stocks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <nav className="flex gap-1 text-sm">
            <Link
              href="/inventory"
              className={cn(
                "rounded-md px-3 py-1.5",
                !lowStock ? "bg-accent font-medium" : "text-muted-foreground",
              )}
            >
              Everything
            </Link>
            <Link
              href="/inventory?low_stock=1"
              className={cn(
                "rounded-md px-3 py-1.5",
                lowStock ? "bg-accent font-medium" : "text-muted-foreground",
              )}
            >
              Running low
            </Link>
          </nav>

          <AddProductDialog />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <InventorySearch defaultValue={search} />
      </div>

      <Suspense fallback={<Skeleton className="mt-4 h-96" />}>
        <ProductTable lowStock={lowStock} search={search} />
      </Suspense>
    </div>
  );
}

async function ProductTable({
  lowStock,
  search,
}: {
  lowStock: boolean;
  search: string;
}) {
  const query = new URLSearchParams();
  if (lowStock) query.set("low_stock", "1");
  if (search) query.set("search", search);

  const { data } = await api<Paginated<Product>>(
    `/inventory${query.toString() ? `?${query}` : ""}`,
  );

  if (data.length === 0) {
    return (
      <div className="mt-6 rounded-xl border bg-card py-16 text-center text-sm text-muted-foreground">
        {lowStock ? "Nothing is running low." : "No products yet."}
      </div>
    );
  }

  const totalUnits = data.reduce((sum, p) => sum + (p.available_count ?? 0), 0);
  const lowStockCount = data.filter((p) => p.is_low_stock).length;

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card px-4 py-3.5">
          <p className="text-muted-foreground text-xs font-medium">Visible listings</p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-foreground">
            {data.length}
          </p>
        </div>
        <div className="rounded-xl border bg-card px-4 py-3.5">
          <p className="text-muted-foreground text-xs font-medium">Units &amp; stock available</p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-primary">
            {totalUnits}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border bg-card px-4 py-3.5 sm:col-span-1">
          <p className="text-muted-foreground text-xs font-medium">Running low</p>
          <p className="gg-numeric mt-1 text-2xl font-semibold tracking-tight text-[#89662e]">
            {lowStockCount}
          </p>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border bg-card shadow-2xs">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground border-b bg-muted/40 text-left">
              <th className="px-4 py-2.5 font-medium">Product</th>
              <th className="px-4 py-2.5 font-medium">Type</th>
              <th className="px-4 py-2.5 text-right font-medium">Available</th>
              <th className="px-4 py-2.5 text-right font-medium">Price</th>
              <th className="px-4 py-2.5 font-medium">State</th>
              <th className="px-4 py-2.5 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map((product) => {
              const thumb = product.images?.[0]?.url ?? null;
              const imageCount = product.images?.length ?? 0;

              return (
              <tr key={product.id} className="hover:bg-accent/40 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/inventory/${product.slug}`}
                      className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/50"
                      aria-label={`View ${product.name}`}
                    >
                      {thumb ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumb}
                            alt={product.name}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                          {imageCount > 1 && (
                            <span className="absolute right-0.5 bottom-0.5 rounded bg-black/70 px-1 text-[9px] font-medium text-white">
                              +{imageCount - 1}
                            </span>
                          )}
                        </>
                      ) : (
                        <ImageOff className="text-muted-foreground/60 size-4" />
                      )}
                    </Link>
                    <div className="min-w-0">
                      <Link
                        href={`/inventory/${product.slug}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {product.name}
                      </Link>
                      <div className="text-muted-foreground text-xs">
                        {product.brand}
                        {specSummary(product.summary_specs) &&
                          ` · ${specSummary(product.summary_specs)}`}
                      </div>
                    </div>
                  </div>
                </td>
              <td className="text-muted-foreground px-4 py-3">
                {product.kind === "unit" ? "Serialised" : "Quantity"}
              </td>
              <td className="gg-numeric px-4 py-3 text-right font-medium">
                {product.available_count}
              </td>
              <td className="gg-numeric text-muted-foreground px-4 py-3 text-right">
                {product.from_price === null ? "—" : naira(product.from_price)}
              </td>
              <td className="px-4 py-3">
                {product.available_count === 0 ? (
                  <span className="text-destructive text-xs font-medium">
                    Out of stock
                  </span>
                ) : product.is_low_stock ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="size-3" />
                    Low
                  </span>
                ) : (
                  <span className="text-muted-foreground text-xs">In stock</span>
                )}
              </td>
              <td className="px-4 py-3 text-right">
                <DeleteProductDialog
                  slug={product.slug}
                  productName={product.name}
                  triggerVariant="icon"
                />
              </td>
            </tr>
              );
            })}
        </tbody>
      </table>
    </div>
    </>
  );
}
