"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Pencil, X } from "lucide-react";
import { toast } from "sonner";

import { DeleteUnitDialog } from "@/components/inventory/delete-unit-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { margin, naira, specSummary } from "@/lib/format";
import type { ProductUnit, UnitStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Every machine on record, sold ones included.
 *
 * Supports inline price/cost/grade editing for unsold units so staff can
 * reprice individual laptops directly from the product page.
 */
const STATUS: Record<UnitStatus, { label: string; className: string }> = {
  available: {
    label: "Available",
    className: "text-emerald-700 dark:text-emerald-400",
  },
  reserved: {
    label: "Reserved",
    className: "text-amber-700 dark:text-amber-400",
  },
  sold: { label: "Sold", className: "text-muted-foreground" },
  returned: { label: "Returned", className: "text-muted-foreground" },
  faulty: { label: "Faulty", className: "text-destructive" },
};

export function UnitTable({ units }: { units: ProductUnit[] }) {
  const router = useRouter();
  const [editingSku, setEditingSku] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editCost, setEditCost] = useState("");
  const [editGrade, setEditGrade] = useState("");
  const [saving, setSaving] = useState(false);

  if (units.length === 0) {
    return (
      <p className="text-muted-foreground mt-4 text-sm">
        No machines on record for this listing yet.
      </p>
    );
  }

  // Present only when the viewer holds `reports.view` — decided by the API.
  const showCost = units.some((unit) => unit.cost !== null && unit.cost !== undefined);

  function startEdit(unit: ProductUnit) {
    setEditingSku(unit.sku);
    setEditPrice(String(unit.price));
    setEditCost(unit.cost != null ? String(unit.cost) : "");
    setEditGrade(unit.grade ?? "");
  }

  async function saveEdit(unit: ProductUnit) {
    const parsedPrice = parseInt(editPrice, 10);
    if (!parsedPrice || parsedPrice < 1) {
      toast.error("Enter a valid selling price.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        price: parsedPrice,
        grade: editGrade || null,
      };
      if (showCost) {
        payload.cost = editCost.trim() ? parseInt(editCost, 10) : null;
      }

      const res = await fetch(
        `/admin/api/inventory/units/${encodeURIComponent(unit.sku)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Could not update unit price.");

      toast.success(`Updated pricing for ${unit.sku}`);
      setEditingSku(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update unit.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3 overflow-x-auto rounded-xl border bg-card shadow-2xs">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-muted-foreground border-b bg-muted/40 text-left">
            <th className="px-4 py-2.5 font-medium">SKU</th>
            <th className="px-3 py-2.5 font-medium">Specs</th>
            <th className="px-3 py-2.5 font-medium">Condition</th>
            <th className="px-3 py-2.5 text-right font-medium">Price</th>
            {showCost && (
              <th className="px-3 py-2.5 text-right font-medium">Cost / margin</th>
            )}
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 text-right font-medium">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {units.map((unit) => {
            const m = margin(unit.price, unit.cost);
            const tone = STATUS[unit.status];
            const isEditing = editingSku === unit.sku;
            const canEdit = unit.status !== "sold";

            return (
              <tr
                key={unit.id}
                className={cn(
                  "hover:bg-accent/30 transition-colors",
                  unit.status === "sold" && "opacity-60",
                )}
              >
                <td className="gg-numeric px-4 py-3 font-medium">
                  {unit.sku}
                  {unit.serial && (
                    <div className="text-muted-foreground text-xs font-normal">
                      {unit.serial}
                    </div>
                  )}
                </td>
                <td className="text-muted-foreground gg-numeric px-3 py-3">
                  {specSummary(unit.specs) || "—"}
                  {unit.specs.battery_health != null && (
                    <div className="text-xs">
                      Battery {unit.specs.battery_health}%
                    </div>
                  )}
                </td>
                <td className="text-muted-foreground px-3 py-3 capitalize">
                  {isEditing ? (
                    <select
                      aria-label="Unit grade"
                      value={editGrade}
                      onChange={(e) => setEditGrade(e.target.value)}
                      className="h-8 rounded-md border bg-background px-2 text-xs text-foreground"
                    >
                      <option value="">No grade</option>
                      <option value="A">Grade A</option>
                      <option value="B">Grade B</option>
                      <option value="C">Grade C</option>
                    </select>
                  ) : (
                    <>
                      {unit.condition.replace("_", " ")}
                      {unit.grade && ` · ${unit.grade}`}
                    </>
                  )}
                </td>
                <td className="gg-numeric px-3 py-3 text-right font-medium">
                  {isEditing ? (
                    <Input
                      type="number"
                      min="1"
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="gg-numeric ml-auto h-8 w-32 bg-background text-right text-xs"
                      aria-label="Selling price in Naira"
                    />
                  ) : (
                    naira(unit.price)
                  )}
                </td>
                {showCost && (
                  <td className="gg-numeric px-3 py-3 text-right">
                    {isEditing ? (
                      <Input
                        type="number"
                        min="0"
                        value={editCost}
                        onChange={(e) => setEditCost(e.target.value)}
                        className="gg-numeric ml-auto h-8 w-28 bg-background text-right text-xs"
                        placeholder="Cost ₦"
                        aria-label="Cost price in Naira"
                      />
                    ) : unit.cost != null ? (
                      <>
                        {naira(unit.cost)}
                        {m && (
                          <div className="text-muted-foreground text-xs">
                            +{naira(m.profit)} ({m.percent}%)
                          </div>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                )}
                <td className={cn("px-3 py-3 text-xs font-medium", tone.className)}>
                  {tone.label}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    {isEditing ? (
                      <>
                        <Button
                          type="button"
                          size="icon-xs"
                          disabled={saving}
                          onClick={() => saveEdit(unit)}
                          title="Save price"
                        >
                          {saving ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Check className="size-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={saving}
                          onClick={() => setEditingSku(null)}
                          title="Cancel"
                        >
                          <X className="size-3.5" />
                        </Button>
                      </>
                    ) : (
                      <>
                        {canEdit && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => startEdit(unit)}
                            title="Edit price & grade"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                        )}
                        {unit.status !== "sold" && unit.status !== "reserved" && (
                          <DeleteUnitDialog sku={unit.sku} serial={unit.serial} />
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
