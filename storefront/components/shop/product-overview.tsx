"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { ProductGallery } from "@/components/shop/product-gallery";
import { UnitPicker } from "@/components/shop/unit-picker";
import { SaveToWishlist } from "@/components/shop/save-to-wishlist";
import { askAbout, photosFor } from "@/lib/garden";
import { naira, warrantyLabel } from "@/lib/format";
import type { Product } from "@/lib/types";

export function ProductOverview({
  product,
  children,
}: {
  product: Product;
  children: ReactNode;
}) {
  const units = product.units ?? [];
  const requested = useSearchParams().get("unit");
  const selected = requested
    ? units.find((unit) => unit.sku === requested)
    : units[0];
  function selectUnit(sku: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("unit", sku);
    window.history.replaceState(null, "", url);
  }
  const battery = selected?.specs.battery_health;
  return (
    <div className="mt-7 grid gap-8 lg:grid-cols-2 lg:gap-14">
      <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
        <ProductGallery
          className="lg:static"
          key={selected?.id}
          productName={product.name}
          images={photosFor(product, selected)}
        />
        {selected && (
          <section className="garden-record hidden lg:block" aria-live="polite">
            <h2 className="garden-label">Your selection · {selected.sku}</h2>
            <dl>
              <div>
                <dt>Price</dt>
                <dd>{naira(selected.price)}</dd>
              </div>
              {selected.grade && (
                <div>
                  <dt>Cosmetic grade</dt>
                  <dd>Grade {selected.grade}</dd>
                </div>
              )}
              {typeof battery === "number" && (
                <div>
                  <dt>Battery health</dt>
                  <dd>{battery}%</dd>
                </div>
              )}
              <div>
                <dt>Warranty</dt>
                <dd>{warrantyLabel(product.warranty_months)}</dd>
              </div>
            </dl>
          </section>
        )}
        <a
          className="garden-link mt-4"
          href={askAbout(product, selected)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle className="size-4" />
          {selected
            ? "Ask for photos of this unit"
            : "Ask about this product"}{" "}
          on WhatsApp
        </a>
      </div>
      <div className="min-w-0">
        {children}
        {requested &&
          !selected &&
          product.kind === "unit" &&
          product.in_stock && (
            <div
              role="status"
              className="mt-5 rounded-lg border bg-white p-4 text-sm"
            >
              The linked unit isn’t available.{" "}
              <button
                type="button"
                className="garden-link underline"
                onClick={() => {
                  const url = new URL(window.location.href);
                  url.searchParams.delete("unit");
                  window.history.replaceState(null, "", url);
                }}
              >
                View current stock
              </button>
            </div>
          )}
        <div className="mt-6">
          {(!product.in_stock || selected || product.kind === "stocked") && (
            <UnitPicker
              product={product}
              selected={selected}
              onSelect={selectUnit}
            />
          )}
          <SaveToWishlist productId={product.id} />
        </div>
        <p className="text-muted-foreground mt-6 border-t pt-5 text-sm leading-relaxed">
          Nationwide delivery after full payment. No pay on delivery, swaps or
          trade-ins. Prefer to see it first?{" "}
          <Link className="garden-link underline" href="/#visit">
            Visit the store
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
