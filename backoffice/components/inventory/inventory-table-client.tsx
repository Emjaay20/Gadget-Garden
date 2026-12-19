"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  ImageOff,
  Loader2,
  Pencil,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { DeleteProductDialog } from "@/components/inventory/delete-product-dialog";
import { ViewOnStoreButton } from "@/components/inventory/view-on-store-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { naira, specSummary } from "@/lib/format";
import { storefrontPath } from "@/lib/storefront-url";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";

type Facets = {
  brands: string[];
  categories: Array<{ id: number; slug: string; name: string }>;
};

type Props = {
  products: Product[];
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
    facets?: Facets;
  };
  filters: {
    search: string;
    category: string;
    brand: string;
    kind: string;
    status: string;
    featured: boolean;
    sort: string;
    perPage: number;
  };
};

export function InventoryTableClient({ products, meta, filters }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const [selected, setSelected] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>("");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // WooCommerce-style inline Quick Edit state
  const [quickEditSlug, setQuickEditSlug] = useState<string | null>(null);
  const [qeName, setQeName] = useState("");
  const [qeCategoryId, setQeCategoryId] = useState("");
  const [qePrice, setQePrice] = useState("");
  const [qeCompareAt, setQeCompareAt] = useState("");
  const [qeThreshold, setQeThreshold] = useState("");
  const [qeActive, setQeActive] = useState(true);
  const [qeFeatured, setQeFeatured] = useState(false);
  const [qeSaving, setQeSaving] = useState(false);

  const allSelected =
    products.length > 0 && products.every((p) => selected.includes(p.slug));

  function updateQuery(patch: Record<string, string | null>, resetPage = true) {
    const params = new URLSearchParams(searchParams.toString());
    if (resetPage) params.delete("page");
    params.delete("low_stock");

    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") params.delete(k);
      else params.set(k, v);
    }

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/inventory?${qs}` : "/inventory");
    });
  }

  function clearFilters() {
    startTransition(() => {
      router.push("/inventory");
    });
  }

  function toggleAll() {
    if (allSelected) setSelected([]);
    else setSelected(products.map((p) => p.slug));
  }

  function toggleOne(slug: string) {
    setSelected((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  }

  function openQuickEdit(p: Product) {
    if (quickEditSlug === p.slug) {
      setQuickEditSlug(null);
      return;
    }
    setQuickEditSlug(p.slug);
    setQeName(p.name);
    setQeCategoryId(p.category?.id ?? "");
    setQePrice(p.from_price !== null ? String(p.from_price) : "");
    setQeCompareAt(p.compare_at_price !== null ? String(p.compare_at_price) : "");
    setQeThreshold(String(p.low_stock_threshold ?? (p.kind === "unit" ? 2 : 5)));
    setQeActive(p.is_active ?? true);
    setQeFeatured(p.is_featured);
  }

  async function saveQuickEdit(product: Product) {
    setQeSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: qeName.trim(),
        is_active: qeActive,
        is_featured: qeFeatured,
        low_stock_threshold: Number(qeThreshold) || 0,
      };
      if (qeCategoryId) payload.category_id = Number(qeCategoryId);
      if (product.kind === "stocked") {
        if (qePrice.trim()) payload.price = Number(qePrice);
        payload.compare_at_price = qeCompareAt.trim() ? Number(qeCompareAt) : null;
      }

      const res = await fetch(`/admin/api/inventory/${encodeURIComponent(product.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Quick edit failed.");

      toast.success(`Updated ${qeName.trim()}`, {
        action: {
          label: "View on store",
          onClick: () =>
            window.open(
              storefrontPath(`/product/${encodeURIComponent(product.slug)}`),
              "_blank",
              "noopener,noreferrer",
            ),
        },
      });
      setQuickEditSlug(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setQeSaving(false);
    }
  }

  async function toggleField(
    product: Product,
    field: "is_featured" | "is_active",
    nextVal: boolean,
  ) {
    setBusySlug(product.slug);
    try {
      const res = await fetch(`/admin/api/inventory/${encodeURIComponent(product.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextVal }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Update failed.");

      toast.success(
        field === "is_featured"
          ? nextVal
            ? `Featured ${product.name} on homepage`
            : `Removed ${product.name} from featured`
          : nextVal
            ? `Published ${product.name}`
            : `Moved ${product.name} to Draft`,
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusySlug(null);
    }
  }

  async function duplicateProduct(product: Product) {
    setBusySlug(product.slug);
    try {
      const res = await fetch(
        `/admin/api/inventory/${encodeURIComponent(product.slug)}/duplicate`,
        { method: "POST" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Duplicate failed.");

      toast.success(`Duplicated "${product.name}" as draft.`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Duplicate failed.");
    } finally {
      setBusySlug(null);
    }
  }

  async function applyBulk() {
    if (!bulkAction || selected.length === 0) return;
    if (
      bulkAction === "delete" &&
      !window.confirm(`Permanently delete ${selected.length} selected product(s)?`)
    ) {
      return;
    }

    setBulkBusy(true);
    try {
      const res = await fetch("/admin/api/inventory/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slugs: selected, action: bulkAction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Bulk action failed.");

      toast.success(json.message || "Bulk action completed.");
      setSelected([]);
      setBulkAction("");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk action failed.");
    } finally {
      setBulkBusy(false);
    }
  }

  const hasActiveFilters = Boolean(
    filters.category ||
      filters.brand ||
      filters.kind ||
      filters.status ||
      filters.featured ||
      filters.search ||
      filters.sort !== "name_asc",
  );

  const startItem = meta.total === 0 ? 0 : (meta.current_page - 1) * meta.per_page + 1;
  const endItem = Math.min(meta.current_page * meta.per_page, meta.total);

  return (
    <div className="mt-5 space-y-4">
      {/* WooCommerce-style Filter & Sort Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 shadow-2xs">
        <span className="text-muted-foreground mr-1 inline-flex h-8 items-center gap-1.5 text-xs font-medium">
          <SlidersHorizontal className="size-3.5" />
          Filters
        </span>

        <Select
          value={filters.category || "__all__"}
          onValueChange={(val) =>
            updateQuery({ category: val === "__all__" ? "" : val })
          }
        >
          <SelectTrigger
            aria-label="Filter by category"
            className={cn(
              "h-8 bg-background text-xs font-medium hover:bg-accent/60",
              filters.category && "border-primary/40 bg-accent/50 text-primary",
            )}
          >
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent position="popper" align="start">
            <SelectItem value="__all__">All categories</SelectItem>
            {(meta.facets?.categories ?? []).map((c) => (
              <SelectItem key={c.slug} value={c.slug}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.brand || "__all__"}
          onValueChange={(val) =>
            updateQuery({ brand: val === "__all__" ? "" : val })
          }
        >
          <SelectTrigger
            aria-label="Filter by brand"
            className={cn(
              "h-8 bg-background text-xs font-medium hover:bg-accent/60",
              filters.brand && "border-primary/40 bg-accent/50 text-primary",
            )}
          >
            <SelectValue placeholder="All brands" />
          </SelectTrigger>
          <SelectContent position="popper" align="start">
            <SelectItem value="__all__">All brands</SelectItem>
            {(meta.facets?.brands ?? []).map((b) => (
              <SelectItem key={b} value={b}>
                {b}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.kind || "__all__"}
          onValueChange={(val) =>
            updateQuery({ kind: val === "__all__" ? "" : val })
          }
        >
          <SelectTrigger
            aria-label="Filter by product type"
            className={cn(
              "h-8 bg-background text-xs font-medium hover:bg-accent/60",
              filters.kind && "border-primary/40 bg-accent/50 text-primary",
            )}
          >
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent position="popper" align="start">
            <SelectItem value="__all__">All types</SelectItem>
            <SelectItem value="unit">Serialised (Laptops)</SelectItem>
            <SelectItem value="stocked">Quantity (Accessories)</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filters.status || "__all__"}
          onValueChange={(val) =>
            updateQuery({ status: val === "__all__" ? "" : val })
          }
        >
          <SelectTrigger
            aria-label="Filter by stock and visibility status"
            className={cn(
              "h-8 bg-background text-xs font-medium hover:bg-accent/60",
              filters.status && "border-primary/40 bg-accent/50 text-primary",
            )}
          >
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent position="popper" align="start">
            <SelectItem value="__all__">All statuses</SelectItem>
            <SelectItem value="active">Published</SelectItem>
            <SelectItem value="draft">Draft / Hidden</SelectItem>
            <SelectItem value="low_stock">Running low</SelectItem>
            <SelectItem value="out_of_stock">Out of stock</SelectItem>
          </SelectContent>
        </Select>

        <Button
          type="button"
          size="sm"
          variant={filters.featured ? "default" : "outline"}
          className="h-8 gap-1.5 rounded-lg text-xs font-medium"
          onClick={() => updateQuery({ featured: filters.featured ? null : "1" })}
        >
          <Star className={cn("size-3.5", filters.featured && "fill-current")} />
          Featured
        </Button>

        <div className="ml-auto flex items-center gap-2">
          <Select
            value={filters.sort}
            onValueChange={(val) => updateQuery({ sort: val })}
          >
            <SelectTrigger
              aria-label="Sort products"
              className="h-8 bg-background text-xs font-medium hover:bg-accent/60"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value="name_asc">Sort: Name (A–Z)</SelectItem>
              <SelectItem value="name_desc">Sort: Name (Z–A)</SelectItem>
              <SelectItem value="newest">Sort: Newest first</SelectItem>
              <SelectItem value="price_asc">Sort: Price (Low–High)</SelectItem>
              <SelectItem value="price_desc">Sort: Price (High–Low)</SelectItem>
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1 text-xs text-muted-foreground"
              onClick={clearFilters}
            >
              <X className="size-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Bulk Actions Bar */}
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/25 bg-accent/60 px-4 py-2.5 text-sm">
          <span className="font-medium text-primary">
            {selected.length} selected
          </span>
          <Select value={bulkAction} onValueChange={setBulkAction}>
            <SelectTrigger
              aria-label="Bulk action"
              className="h-8 min-w-44 bg-background text-xs font-medium"
            >
              <SelectValue placeholder="Choose bulk action…" />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              <SelectItem value="publish">Publish (Visible on store)</SelectItem>
              <SelectItem value="unpublish">Move to Draft (Hide)</SelectItem>
              <SelectItem value="feature">Mark as Featured</SelectItem>
              <SelectItem value="unfeature">Remove from Featured</SelectItem>
              <SelectItem value="delete">Delete selected</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs"
            disabled={!bulkAction || bulkBusy}
            onClick={applyBulk}
          >
            {bulkBusy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            Apply
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto h-8 text-xs"
            onClick={() => setSelected([])}
          >
            Clear selection
          </Button>
        </div>
      )}

      {/* Main Inventory Table */}
      {products.length === 0 ? (
        <div className="rounded-xl border bg-card py-16 text-center text-sm text-muted-foreground">
          No products match these filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-2xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b bg-muted/40 text-left">
                <th className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all products on this page"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="size-4 rounded border-input accent-primary"
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">Product</th>
                <th className="px-3 py-2.5 font-medium">Category &amp; Type</th>
                <th className="px-3 py-2.5 text-right font-medium">Available</th>
                <th className="px-3 py-2.5 text-right font-medium">Price</th>
                <th className="px-3 py-2.5 text-center font-medium">Featured</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {products.map((product) => {
                const thumb = product.images?.[0]?.url ?? null;
                const imageCount = product.images?.length ?? 0;
                const isActive = product.is_active ?? true;
                const isBusy = busySlug === product.slug;
                const isEditing = quickEditSlug === product.slug;

                return (
                  <Fragment key={product.id}>
                    <tr
                      className={cn(
                        "transition-colors hover:bg-accent/40",
                        selected.includes(product.slug) && "bg-accent/30",
                      )}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${product.name}`}
                          checked={selected.includes(product.slug)}
                          onChange={() => toggleOne(product.slug)}
                          className="size-4 rounded border-input accent-primary"
                        />
                      </td>
                      <td className="px-3 py-3">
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
                      <td className="px-3 py-3">
                        <div className="text-xs font-medium text-foreground">
                          {product.category?.name ?? "Uncategorised"}
                        </div>
                        <div className="text-muted-foreground text-[11px]">
                          {product.kind === "unit" ? "Serialised" : "Quantity"}
                        </div>
                      </td>
                      <td className="gg-numeric px-3 py-3 text-right">
                        <div className="font-medium">{product.available_count}</div>
                        {product.available_count === 0 ? (
                          <span className="text-destructive text-[11px] font-medium">
                            Out of stock
                          </span>
                        ) : product.is_low_stock ? (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700">
                            <AlertTriangle className="size-3" />
                            Low
                          </span>
                        ) : null}
                      </td>
                      <td className="gg-numeric px-3 py-3 text-right font-medium text-foreground">
                        {product.from_price === null ? "—" : naira(product.from_price)}
                        {product.price_is_from && (
                          <span className="text-muted-foreground block text-[10px] font-normal">
                            from
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            toggleField(product, "is_featured", !product.is_featured)
                          }
                          title={
                            product.is_featured
                              ? "Featured on homepage (click to unfeature)"
                              : "Click to feature on homepage"
                          }
                          className="inline-flex size-8 items-center justify-center rounded-md transition-colors hover:bg-muted disabled:opacity-50"
                        >
                          <Star
                            className={cn(
                              "size-4 transition-colors",
                              product.is_featured
                                ? "fill-amber-500 text-amber-500"
                                : "text-muted-foreground/50 hover:text-amber-500",
                            )}
                          />
                        </button>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => toggleField(product, "is_active", !isActive)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors disabled:opacity-50",
                            isActive
                              ? "bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20"
                              : "bg-muted text-muted-foreground hover:bg-muted/80",
                          )}
                          title={isActive ? "Published (click to hide)" : "Draft (click to publish)"}
                        >
                          {isActive ? (
                            <Eye className="size-3" />
                          ) : (
                            <EyeOff className="size-3" />
                          )}
                          {isActive ? "Published" : "Draft"}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <ViewOnStoreButton slug={product.slug} variant="icon" />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Quick edit"
                            onClick={() => openQuickEdit(product)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Duplicate as draft"
                            disabled={isBusy}
                            onClick={() => duplicateProduct(product)}
                          >
                            <Copy className="size-3.5" />
                          </Button>
                          <DeleteProductDialog
                            slug={product.slug}
                            productName={product.name}
                            triggerVariant="icon"
                          />
                        </div>
                      </td>
                    </tr>

                    {/* Inline Quick Edit Row */}
                    {isEditing && (
                      <tr className="bg-muted/35">
                        <td colSpan={8} className="px-4 py-4">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                            <div className="sm:col-span-2">
                              <label className="text-muted-foreground mb-1 block text-[11px] font-medium">
                                Product name
                              </label>
                              <Input
                                value={qeName}
                                onChange={(e) => setQeName(e.target.value)}
                                className="h-8 bg-background text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-muted-foreground mb-1 block text-[11px] font-medium">
                                Category
                              </label>
                              <select
                                value={qeCategoryId}
                                onChange={(e) => setQeCategoryId(e.target.value)}
                                className="h-8 w-full rounded-md border bg-background px-2 text-xs"
                              >
                                {(meta.facets?.categories ?? []).map((c) => (
                                  <option key={c.id} value={String(c.id)}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            {product.kind === "stocked" ? (
                              <>
                                <div>
                                  <label className="text-muted-foreground mb-1 block text-[11px] font-medium">
                                    Price (₦)
                                  </label>
                                  <Input
                                    type="number"
                                    value={qePrice}
                                    onChange={(e) => setQePrice(e.target.value)}
                                    className="h-8 bg-background text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="text-muted-foreground mb-1 block text-[11px] font-medium">
                                    Compare-at (₦)
                                  </label>
                                  <Input
                                    type="number"
                                    value={qeCompareAt}
                                    onChange={(e) => setQeCompareAt(e.target.value)}
                                    className="h-8 bg-background text-xs"
                                    placeholder="Optional"
                                  />
                                </div>
                              </>
                            ) : (
                              <div className="sm:col-span-2 flex items-end pb-1.5 text-xs text-muted-foreground">
                                Serialised laptop prices are managed per physical unit.
                              </div>
                            )}
                            <div>
                              <label className="text-muted-foreground mb-1 block text-[11px] font-medium">
                                Low-stock alert
                              </label>
                              <Input
                                type="number"
                                value={qeThreshold}
                                onChange={(e) => setQeThreshold(e.target.value)}
                                className="h-8 bg-background text-xs"
                              />
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-4 text-xs">
                              <label className="inline-flex items-center gap-1.5 font-medium">
                                <input
                                  type="checkbox"
                                  checked={qeActive}
                                  onChange={(e) => setQeActive(e.target.checked)}
                                  className="size-3.5 accent-primary"
                                />
                                Published on storefront
                              </label>
                              <label className="inline-flex items-center gap-1.5 font-medium">
                                <input
                                  type="checkbox"
                                  checked={qeFeatured}
                                  onChange={(e) => setQeFeatured(e.target.checked)}
                                  className="size-3.5 accent-primary"
                                />
                                Featured on homepage
                              </label>
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs"
                                onClick={() => setQuickEditSlug(null)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="h-8 text-xs"
                                disabled={qeSaving}
                                onClick={() => saveQuickEdit(product)}
                              >
                                {qeSaving && (
                                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                                )}
                                Save changes
                              </Button>
                            </div>
                          </div>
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

      {/* Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="gg-numeric">
            Showing <strong className="text-foreground">{startItem}</strong>–
            <strong className="text-foreground">{endItem}</strong> of{" "}
            <strong className="text-foreground">{meta.total}</strong> products
          </span>

          <Select
            value={String(filters.perPage)}
            onValueChange={(val) => updateQuery({ per_page: val })}
          >
            <SelectTrigger
              aria-label="Rows per page"
              size="sm"
              className="h-7 bg-card text-xs font-medium text-foreground"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              <SelectItem value="15">15 / page</SelectItem>
              <SelectItem value="25">25 / page</SelectItem>
              <SelectItem value="50">50 / page</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 text-xs"
            disabled={meta.current_page <= 1}
            onClick={() =>
              updateQuery({ page: String(meta.current_page - 1) }, false)
            }
          >
            <ChevronLeft className="size-3.5" />
            Previous
          </Button>
          <span className="gg-numeric px-2 font-medium text-foreground">
            Page {meta.current_page} of {meta.last_page}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 text-xs"
            disabled={meta.current_page >= meta.last_page}
            onClick={() =>
              updateQuery({ page: String(meta.current_page + 1) }, false)
            }
          >
            Next
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
