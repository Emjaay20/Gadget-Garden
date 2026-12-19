"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Save,
  Loader2,
  Plus,
  Trash2,
  Sparkles,
  CheckCircle2,
  Layers,
  Cpu,
} from "lucide-react";

function YoutubeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { storefrontPath } from "@/lib/storefront-url";
import type { Product } from "@/lib/types";

type Props = {
  product: Product;
};

const AVAILABLE_PROPERTIES = [
  "Touch screen",
  "2 in 1",
  "Detachable",
  "Standard Clamshell",
];

function getYouTubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i,
  );
  return match ? match[1] : null;
}

export function ProductDetailsEditor({ product }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const [name, setName] = useState(product.name ?? "");
  const [brand, setBrand] = useState(product.brand ?? "");
  const [price, setPrice] = useState(
    product.from_price !== null ? String(product.from_price) : "",
  );
  const [compareAtPrice, setCompareAtPrice] = useState(
    product.compare_at_price !== null ? String(product.compare_at_price) : "",
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(product.low_stock_threshold ?? (product.kind === "unit" ? 2 : 5)),
  );
  const [shortDescription, setShortDescription] = useState(
    product.short_description ?? "",
  );
  const [description, setDescription] = useState(product.description ?? "");
  const [highlights, setHighlights] = useState<string[]>(
    product.highlights && product.highlights.length > 0
      ? product.highlights
      : [""],
  );
  const [warrantyMonths, setWarrantyMonths] = useState(
    String(product.warranty_months ?? 3),
  );
  const [properties, setProperties] = useState<string[]>(
    product.properties ?? [],
  );
  const [youtubeUrl, setYoutubeUrl] = useState(product.youtube_url ?? "");
  const [processor, setProcessor] = useState(product.processor ?? "");
  const [ramGb, setRamGb] = useState(product.ram_gb ? String(product.ram_gb) : "");
  const [storageGb, setStorageGb] = useState(product.storage_gb ? String(product.storage_gb) : "");
  const [storageType, setStorageType] = useState(product.storage_type ?? "SSD");
  const [screenSize, setScreenSize] = useState(product.screen_size ?? "");
  const [resolution, setResolution] = useState(product.resolution ?? "");
  const [graphics, setGraphics] = useState(product.graphics ?? "");
  const [color, setColor] = useState(product.color ?? "");

  function toggleProperty(prop: string) {
    setProperties((prev) =>
      prev.includes(prop) ? prev.filter((p) => p !== prop) : [...prev, prop],
    );
  }

  function handleAddHighlight() {
    if (highlights.length < 8) {
      setHighlights([...highlights, ""]);
    }
  }

  function handleRemoveHighlight(index: number) {
    const updated = highlights.filter((_, i) => i !== index);
    setHighlights(updated.length > 0 ? updated : [""]);
  }

  function handleHighlightChange(index: number, value: string) {
    const updated = [...highlights];
    updated[index] = value;
    setHighlights(updated);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const filteredHighlights = highlights
        .map((h) => h.trim())
        .filter(Boolean);

      const payload: Record<string, unknown> = {
        name: name.trim(),
        brand: brand.trim(),
        short_description: shortDescription.trim() || null,
        description: description.trim() || null,
        highlights: filteredHighlights,
        warranty_months: parseInt(warrantyMonths, 10) || 0,
        low_stock_threshold: parseInt(lowStockThreshold, 10) || 0,
        properties: properties.length > 0 ? properties : null,
        youtube_url: youtubeUrl.trim() || null,
        processor: processor.trim() || null,
        ram_gb: ramGb ? parseInt(ramGb, 10) : null,
        storage_gb: storageGb ? parseInt(storageGb, 10) : null,
        storage_type: storageType.trim() || null,
        screen_size: screenSize.trim() || null,
        resolution: resolution.trim() || null,
        graphics: graphics.trim() || null,
        color: color.trim() || null,
      };

      if (product.kind === "stocked") {
        if (price.trim()) {
          payload.price = parseInt(price, 10);
        }
        payload.compare_at_price = compareAtPrice.trim()
          ? parseInt(compareAtPrice, 10)
          : null;
      }

      const res = await fetch(`/admin/api/inventory/${encodeURIComponent(product.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Could not save product details.");
      }

      toast.success("Product details & pricing saved!", {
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
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-emerald-600" />
            <h2 className="text-sm font-semibold tracking-wide uppercase text-foreground">
              Product Listing Copy & Highlights
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Shown on customer product pages, Google search snippets, and cart lines.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          disabled={loading}
          className="gap-1.5 self-start sm:self-auto"
        >
          {loading ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="size-3.5" />
              Save Changes
            </>
          )}
        </Button>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        {/* Name and Brand Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2 space-y-1">
            <Label htmlFor="edit-name" className="text-xs font-semibold">
              Listing Title
            </Label>
            <Input
              id="edit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='e.g. 15" Laptop Backpack'
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="edit-brand" className="text-xs font-semibold">
              Brand
            </Label>
            <Input
              id="edit-brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Targus"
            />
          </div>
        </div>

        {/* Pricing & Inventory Controls */}
        <div className="rounded-lg border bg-muted/25 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground">
            Pricing &amp; Inventory Rules
          </p>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {product.kind === "stocked" ? (
              <>
                <div className="space-y-1">
                  <Label htmlFor="edit-price" className="text-xs font-semibold">
                    Selling Price (₦)
                  </Label>
                  <Input
                    id="edit-price"
                    type="number"
                    min="1"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. 18500"
                    className="gg-numeric bg-background"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-compare-price" className="text-xs font-semibold">
                    Compare-at / Old Price (₦)
                  </Label>
                  <Input
                    id="edit-compare-price"
                    type="number"
                    min="1"
                    value={compareAtPrice}
                    onChange={(e) => setCompareAtPrice(e.target.value)}
                    placeholder="Optional strikethrough"
                    className="gg-numeric bg-background"
                  />
                </div>
              </>
            ) : (
              <div className="sm:col-span-2 flex items-center rounded-md border border-dashed bg-background/60 px-3 py-2 text-xs text-muted-foreground">
                Each serialised machine has its own price — click the pencil icon on any unit in the Machines table above to update its price.
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="edit-warranty" className="text-xs font-semibold">
                Warranty (Months)
              </Label>
              <Input
                id="edit-warranty"
                type="number"
                min="0"
                max="60"
                value={warrantyMonths}
                onChange={(e) => setWarrantyMonths(e.target.value)}
                className="gg-numeric bg-background"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="edit-threshold" className="text-xs font-semibold">
                Low-Stock Alert At
              </Label>
              <Input
                id="edit-threshold"
                type="number"
                min="0"
                max="1000"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="gg-numeric bg-background"
              />
            </div>
          </div>
        </div>

        {/* Properties / Form Factor */}
        <div className="space-y-1.5 pt-1">
          <Label className="text-xs font-semibold flex items-center gap-1.5">
            <Layers className="size-3.5 text-emerald-600" />
            Properties / Form Factor
          </Label>
          <div className="flex flex-wrap gap-2 pt-1">
            {AVAILABLE_PROPERTIES.map((prop) => {
              const active = properties.includes(prop);
              return (
                <button
                  type="button"
                  key={prop}
                  onClick={() => toggleProperty(prop)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 ring-1 ring-emerald-600"
                      : "border-border hover:bg-muted text-muted-foreground"
                  }`}
                >
                  {active ? "✓ " : "+ "}
                  {prop}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Highlights device design factors (e.g. 2 in 1 convertible, Touch screen, Detachable) on product badges.
          </p>
        </div>

        {/* YouTube Review Video */}
        <div className="space-y-2 rounded-lg border border-border/80 bg-muted/15 p-3.5">
          <Label htmlFor="edit-youtube" className="text-xs font-semibold flex items-center gap-1.5">
            <YoutubeIcon className="size-3.5 text-red-600" />
            YouTube Review Video URL
          </Label>
          <Input
            id="edit-youtube"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="e.g. https://www.youtube.com/watch?v=... or https://youtu.be/..."
            className="text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            Customer sees an embedded 16:9 review player on the storefront without our servers streaming video.
          </p>
          {getYouTubeVideoId(youtubeUrl) && (
            <div className="relative mt-2 aspect-video max-w-md overflow-hidden rounded-lg border border-border bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${getYouTubeVideoId(youtubeUrl)}`}
                title="Review preview"
                className="h-full w-full"
                allowFullScreen
              />
            </div>
          )}
        </div>

        {/* Technical Specifications (eBay / Swappa Style) */}
        <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-4">
          <div className="flex items-center justify-between border-b pb-2">
            <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
              <Cpu className="size-3.5 text-primary" />
              Technical Specifications (eBay / Swappa Item Specifics)
            </Label>
            <span className="text-[11px] text-muted-foreground">Appears in customer tech spec table</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <Label htmlFor="edit-spec-processor" className="text-xs font-medium">Processor / CPU</Label>
              <Input
                id="edit-spec-processor"
                placeholder="e.g. Apple M1 Pro (8-Core) or Core i7-1185G7"
                value={processor}
                onChange={(e) => setProcessor(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="edit-spec-ram" className="text-xs font-medium">RAM (GB)</Label>
                <select
                  id="edit-spec-ram"
                  value={ramGb}
                  onChange={(e) => setRamGb(e.target.value)}
                  className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs shadow-xs"
                >
                  <option value="">Select RAM</option>
                  <option value="8">8 GB</option>
                  <option value="16">16 GB</option>
                  <option value="24">24 GB</option>
                  <option value="32">32 GB</option>
                  <option value="64">64 GB</option>
                  <option value="128">128 GB</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-spec-storage" className="text-xs font-medium">Storage (GB)</Label>
                <select
                  id="edit-spec-storage"
                  value={storageGb}
                  onChange={(e) => setStorageGb(e.target.value)}
                  className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs shadow-xs"
                >
                  <option value="">Select SSD</option>
                  <option value="256">256 GB</option>
                  <option value="512">512 GB</option>
                  <option value="1024">1 TB (1024 GB)</option>
                  <option value="2048">2 TB (2048 GB)</option>
                  <option value="4096">4 TB (4096 GB)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="edit-spec-screen" className="text-xs font-medium">Screen Size</Label>
                <Input
                  id="edit-spec-screen"
                  placeholder='e.g. 14.2" or 13.3"'
                  value={screenSize}
                  onChange={(e) => setScreenSize(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-spec-resolution" className="text-xs font-medium">Display Resolution</Label>
                <Input
                  id="edit-spec-resolution"
                  placeholder="e.g. Liquid Retina XDR"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="edit-spec-gpu" className="text-xs font-medium">Graphics / GPU</Label>
                <Input
                  id="edit-spec-gpu"
                  placeholder="e.g. Apple 14-Core / RTX 3060"
                  value={graphics}
                  onChange={(e) => setGraphics(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-spec-color" className="text-xs font-medium">Color</Label>
                <Input
                  id="edit-spec-color"
                  placeholder="e.g. Space Gray / Silver"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Short Description */}
        <div className="space-y-1">
          <Label htmlFor="edit-short-desc" className="text-xs font-semibold">
            Short Tagline (Displayed above price)
          </Label>
          <Input
            id="edit-short-desc"
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder='e.g. Padded 15" compartment, water-resistant weather shell.'
          />
        </div>


        {/* Full Commercial Description */}
        <div className="space-y-1">
          <Label htmlFor="edit-desc" className="text-xs font-semibold">
            Full Product Description (Markdown / Commercial Copy)
          </Label>
          <Textarea
            id="edit-desc"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detailed features, durability, materials, ergonomics, warranty..."
            className="text-sm font-sans"
          />
        </div>

        {/* Highlights Bullet Points */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold">
              Key Selling Highlights (Card Badges)
            </Label>
            {highlights.length < 8 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleAddHighlight}
                className="h-7 text-xs text-emerald-600 hover:text-emerald-700"
              >
                <Plus className="size-3 mr-1" />
                Add Highlight
              </Button>
            )}
          </div>

          <div className="space-y-2">
            {highlights.map((h, i) => (
              <div key={i} className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                <Input
                  value={h}
                  onChange={(e) => handleHighlightChange(i, e.target.value)}
                  placeholder={`Feature ${i + 1} (e.g. Dedicated shock-absorbing laptop compartment)`}
                  className="text-xs h-9"
                />
                {highlights.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveHighlight(i)}
                    className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <Button type="submit" size="sm" disabled={loading} className="gap-1.5">
            {loading ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="size-3.5" />
                Save Product Details
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
