"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FolderTree, Loader2, Plus, Tag, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { naira } from "@/lib/format";
import type { StoreCategory, StoreCoupon, StoreDeliveryZone } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  initialCoupons: StoreCoupon[];
  initialZones: StoreDeliveryZone[];
  initialCategories: StoreCategory[];
};

export function StoreSettingsClient({
  initialCoupons,
  initialZones,
  initialCategories,
}: Props) {
  const router = useRouter();

  /* ------------------------------------------------------------ Coupons */
  const [coupons, setCoupons] = useState(initialCoupons);
  const [cCode, setCCode] = useState("");
  const [cType, setCType] = useState<"fixed" | "percent">("fixed");
  const [cValue, setCValue] = useState("");
  const [cMinOrder, setCMinOrder] = useState("");
  const [cLimit, setCLimit] = useState("");
  const [cExpires, setCExpires] = useState("");
  const [cFirstOnly, setCFirstOnly] = useState(false);
  const [cBusy, setCBusy] = useState(false);

  async function addCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCBusy(true);
    try {
      const res = await fetch("/admin/api/store/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: cCode.trim().toUpperCase(),
          type: cType,
          value: Number(cValue),
          min_order_amount: cMinOrder ? Number(cMinOrder) : 0,
          usage_limit: cLimit ? Number(cLimit) : null,
          expires_at: cExpires || null,
          is_first_order_only: cFirstOnly,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Could not create promo code.");
      setCoupons((prev) => [json.data, ...prev]);
      setCCode("");
      setCValue("");
      setCMinOrder("");
      setCLimit("");
      setCExpires("");
      setCFirstOnly(false);
      toast.success(`Promo code ${json.data.code} created.`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create coupon.");
    } finally {
      setCBusy(false);
    }
  }

  async function toggleCoupon(coupon: StoreCoupon) {
    try {
      const res = await fetch(`/admin/api/store/coupons/${coupon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !coupon.is_active }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Update failed.");
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? json.data : c)));
      toast.success(json.data.is_active ? "Promo code activated." : "Promo code paused.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function deleteCoupon(coupon: StoreCoupon) {
    if (!window.confirm(`Delete promo code ${coupon.code}?`)) return;
    try {
      const res = await fetch(`/admin/api/store/coupons/${coupon.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Could not delete promo code.");
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
      toast.success(`Deleted ${coupon.code}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  /* ----------------------------------------------------- Delivery Zones */
  const [zones, setZones] = useState(initialZones);
  const [zName, setZName] = useState("");
  const [zFee, setZFee] = useState("");
  const [zFreeAbove, setZFreeAbove] = useState("");
  const [zBusy, setZBusy] = useState(false);

  async function addZone(e: React.FormEvent) {
    e.preventDefault();
    setZBusy(true);
    try {
      const res = await fetch("/admin/api/store/delivery-zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: zName.trim(),
          fee: Number(zFee) || 0,
          free_above: zFreeAbove ? Number(zFreeAbove) : null,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Could not add delivery zone.");
      setZones((prev) => [...prev, json.data]);
      setZName("");
      setZFee("");
      setZFreeAbove("");
      toast.success(`Added delivery zone ${json.data.name}.`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add zone.");
    } finally {
      setZBusy(false);
    }
  }

  async function updateZone(zone: StoreDeliveryZone, patch: Partial<StoreDeliveryZone>) {
    try {
      const res = await fetch(`/admin/api/store/delivery-zones/${zone.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Update failed.");
      setZones((prev) => prev.map((z) => (z.id === zone.id ? json.data : z)));
      toast.success(`Updated ${zone.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function deleteZone(zone: StoreDeliveryZone) {
    if (!window.confirm(`Delete delivery zone "${zone.name}"?`)) return;
    try {
      const res = await fetch(`/admin/api/store/delivery-zones/${zone.slug}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Could not delete delivery zone.");
      setZones((prev) => prev.filter((z) => z.id !== zone.id));
      toast.success(`Deleted ${zone.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  /* --------------------------------------------------------- Categories */
  const [categories, setCategories] = useState(initialCategories);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catBusy, setCatBusy] = useState(false);

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    setCatBusy(true);
    try {
      const res = await fetch("/admin/api/store/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          description: catDesc.trim() || null,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Could not create category.");
      setCategories((prev) => [...prev, json.data]);
      setCatName("");
      setCatDesc("");
      toast.success(`Created category ${json.data.name}.`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create category.");
    } finally {
      setCatBusy(false);
    }
  }

  async function toggleCategory(category: StoreCategory) {
    try {
      const res = await fetch(`/admin/api/store/categories/${category.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !category.is_active }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Update failed.");
      setCategories((prev) => prev.map((c) => (c.id === category.id ? json.data : c)));
      toast.success(json.data.is_active ? "Category shown on store." : "Category hidden.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function deleteCategory(category: StoreCategory) {
    if (!window.confirm(`Delete category "${category.name}"?`)) return;
    try {
      const res = await fetch(`/admin/api/store/categories/${category.slug}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Could not delete category.");
      setCategories((prev) => prev.filter((c) => c.id !== category.id));
      toast.success(`Deleted ${category.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <Tabs defaultValue="coupons" className="mt-6">
      <TabsList className="grid w-full max-w-md grid-cols-3">
        <TabsTrigger value="coupons" className="gap-1.5">
          <Tag className="size-3.5" />
          Coupons
        </TabsTrigger>
        <TabsTrigger value="delivery" className="gap-1.5">
          <Truck className="size-3.5" />
          Delivery
        </TabsTrigger>
        <TabsTrigger value="categories" className="gap-1.5">
          <FolderTree className="size-3.5" />
          Categories
        </TabsTrigger>
      </TabsList>

      {/* COUPONS TAB */}
      <TabsContent value="coupons" className="mt-6 space-y-6">
        <form
          onSubmit={addCoupon}
          className="rounded-xl border bg-card p-5 shadow-2xs"
        >
          <h2 className="text-sm font-semibold">Create promo code</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Input
              placeholder="Code (e.g. WELCOME5K)"
              value={cCode}
              onChange={(e) => setCCode(e.target.value.toUpperCase())}
              required
            />
            <select
              value={cType}
              onChange={(e) => setCType(e.target.value as "fixed" | "percent")}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="fixed">Fixed (₦ off)</option>
              <option value="percent">Percent (% off)</option>
            </select>
            <Input
              type="number"
              min="1"
              placeholder={cType === "fixed" ? "Amount (₦)" : "Percent (%)"}
              value={cValue}
              onChange={(e) => setCValue(e.target.value)}
              required
            />
            <Input
              type="number"
              min="0"
              placeholder="Min order (₦)"
              value={cMinOrder}
              onChange={(e) => setCMinOrder(e.target.value)}
            />
            <Input
              type="number"
              min="1"
              placeholder="Usage limit"
              value={cLimit}
              onChange={(e) => setCLimit(e.target.value)}
            />
            <Input
              type="date"
              value={cExpires}
              onChange={(e) => setCExpires(e.target.value)}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <input
                type="checkbox"
                checked={cFirstOnly}
                onChange={(e) => setCFirstOnly(e.target.checked)}
                className="size-3.5 accent-primary"
              />
              First-time buyers only
            </label>
            <Button type="submit" size="sm" disabled={cBusy}>
              {cBusy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Plus className="mr-1.5 size-4" />}
              Create coupon
            </Button>
          </div>
        </form>

        <div className="overflow-x-auto rounded-xl border bg-card shadow-2xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b bg-muted/40 text-left">
                <th className="px-4 py-2.5 font-medium">Code</th>
                <th className="px-4 py-2.5 font-medium">Discount</th>
                <th className="px-4 py-2.5 font-medium">Min order</th>
                <th className="px-4 py-2.5 font-medium">Usage</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {coupons.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    No promo codes yet.
                  </td>
                </tr>
              ) : (
                coupons.map((c) => (
                  <tr key={c.id} className="hover:bg-accent/40">
                    <td className="px-4 py-3 font-mono font-semibold text-primary">
                      {c.code}
                      {c.is_first_order_only && (
                        <span className="ml-2 rounded bg-muted px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground">
                          1st order
                        </span>
                      )}
                    </td>
                    <td className="gg-numeric px-4 py-3 font-medium">
                      {c.type === "percent" ? `${c.value}% off` : naira(c.value)}
                    </td>
                    <td className="gg-numeric px-4 py-3 text-muted-foreground">
                      {c.min_order_amount > 0 ? naira(c.min_order_amount) : "None"}
                    </td>
                    <td className="gg-numeric px-4 py-3 text-muted-foreground">
                      {c.used_count} / {c.usage_limit ?? "∞"}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleCoupon(c)}
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-medium",
                          c.is_active
                            ? "bg-emerald-500/12 text-emerald-800"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {c.is_active ? "Active" : "Paused"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => deleteCoupon(c)}
                        aria-label={`Delete ${c.code}`}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </TabsContent>

      {/* DELIVERY ZONES TAB */}
      <TabsContent value="delivery" className="mt-6 space-y-6">
        <form
          onSubmit={addZone}
          className="rounded-xl border bg-card p-5 shadow-2xs"
        >
          <h2 className="text-sm font-semibold">Add delivery zone</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <Input
              placeholder="Zone name (e.g. Abuja Express)"
              value={zName}
              onChange={(e) => setZName(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <Input
              type="number"
              min="0"
              placeholder="Delivery fee (₦)"
              value={zFee}
              onChange={(e) => setZFee(e.target.value)}
              required
            />
            <Input
              type="number"
              min="0"
              placeholder="Free above (₦, optional)"
              value={zFreeAbove}
              onChange={(e) => setZFreeAbove(e.target.value)}
            />
          </div>
          <div className="mt-4 flex justify-end">
            <Button type="submit" size="sm" disabled={zBusy}>
              {zBusy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Plus className="mr-1.5 size-4" />}
              Add zone
            </Button>
          </div>
        </form>

        <div className="overflow-x-auto rounded-xl border bg-card shadow-2xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b bg-muted/40 text-left">
                <th className="px-4 py-2.5 font-medium">Zone</th>
                <th className="px-4 py-2.5 text-right font-medium">Delivery fee</th>
                <th className="px-4 py-2.5 text-right font-medium">Free shipping above</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {zones.map((z) => (
                <tr key={z.id} className="hover:bg-accent/40">
                  <td className="px-4 py-3 font-medium">{z.name}</td>
                  <td className="gg-numeric px-4 py-3 text-right">
                    <input
                      type="number"
                      defaultValue={z.fee}
                      min={0}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val !== z.fee) {
                          updateZone(z, { fee: val });
                        }
                      }}
                      className="w-28 rounded-md border bg-background px-2 py-1 text-right text-xs"
                    />
                  </td>
                  <td className="gg-numeric px-4 py-3 text-right">
                    <input
                      type="number"
                      defaultValue={z.free_above ?? ""}
                      placeholder="Never"
                      min={0}
                      onBlur={(e) => {
                        const raw = e.target.value.trim();
                        const val = raw ? Number(raw) : null;
                        if (val !== z.free_above) {
                          updateZone(z, { free_above: val });
                        }
                      }}
                      className="w-28 rounded-md border bg-background px-2 py-1 text-right text-xs"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => updateZone(z, { is_active: !z.is_active })}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-medium",
                        z.is_active
                          ? "bg-emerald-500/12 text-emerald-800"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {z.is_active ? "Active" : "Hidden"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => deleteZone(z)}
                      aria-label={`Delete ${z.name}`}
                    >
                      <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TabsContent>

      {/* CATEGORIES TAB */}
      <TabsContent value="categories" className="mt-6 space-y-6">
        <form
          onSubmit={addCategory}
          className="rounded-xl border bg-card p-5 shadow-2xs"
        >
          <h2 className="text-sm font-semibold">Add category</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Input
              placeholder="Category name (e.g. Ultrabooks)"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              required
            />
            <Input
              placeholder="Short description (optional)"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end">
            <Button type="submit" size="sm" disabled={catBusy}>
              {catBusy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Plus className="mr-1.5 size-4" />}
              Add category
            </Button>
          </div>
        </form>

        <div className="overflow-x-auto rounded-xl border bg-card shadow-2xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b bg-muted/40 text-left">
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Slug</th>
                <th className="px-4 py-2.5 text-right font-medium">Products</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-accent/40">
                  <td className="px-4 py-3">
                    <div className="font-medium">{cat.name}</div>
                    {cat.description && (
                      <div className="text-muted-foreground text-xs">{cat.description}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {cat.slug}
                  </td>
                  <td className="gg-numeric px-4 py-3 text-right font-medium">
                    {cat.products_count ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-medium",
                        cat.is_active
                          ? "bg-emerald-500/12 text-emerald-800"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {cat.is_active ? "Visible" : "Hidden"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => deleteCategory(cat)}
                      aria-label={`Delete ${cat.name}`}
                    >
                      <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TabsContent>
    </Tabs>
  );
}
