import Image from "next/image";
import Link from "next/link";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { getFacets, getProducts } from "@/lib/api";
import { toQueryString } from "@/lib/catalogue-query";
import { BRAND_REFERENCE_PHOTOS, photosFor } from "@/lib/garden";
import type { Product } from "@/lib/types";

const BRAND_TAGLINES: Record<string, string> = {
  alienware: "Gaming machines",
  apple: "MacBook & Pro",
  dell: "XPS & Latitude",
  hp: "EliteBook & Pavilion",
  lenovo: "ThinkPad series",
  anker: "GaN chargers",
  baseus: "Hubs & adapters",
  logitech: "Mice & peripherals",
  targus: "Laptop carry",
  microsoft: "Surface lineup",
};

function resolveBrandPreview(brand: string, products: Product[]): string | null {
  const key = brand.trim().toLowerCase();
  const match = products.find(
    (p) => p.brand?.trim().toLowerCase() === key && photosFor(p).length > 0,
  );
  if (match) {
    return photosFor(match)[0]?.url ?? null;
  }
  return BRAND_REFERENCE_PHOTOS[key] ?? null;
}

export async function BrandRow({ products }: { products?: Product[] }) {
  const [facets, catalogue] = await Promise.all([
    getFacets(),
    products ? Promise.resolve(products) : getProducts({ per_page: 24 }).then((r) => r.data),
  ]);

  // One brand is not a choice, and no brands is not a section.
  if (facets.brands.length < 2) return null;

  return (
    <section className="garden-wrap garden-block">
      <Reveal>
        <div className="mb-8">
          <p className="garden-label mb-2">Shop by brand</p>
          <h2 className="garden-title">
            Brands we <em>carry.</em>
          </h2>
        </div>
      </Reveal>

      <Stagger className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
        {facets.brands.slice(0, 12).map((brand) => {
          const preview = resolveBrandPreview(brand, catalogue);
          const tagline =
            BRAND_TAGLINES[brand.trim().toLowerCase()] ?? "In-stock models";
          const isStudioCutout = preview?.startsWith("/garden/");

          return (
            <StaggerItem key={brand}>
              <Link
                href={`/shop${toQueryString({ brand: [brand] })}`}
                className="garden-brand-tile group focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"
              >
                <div className="garden-brand-meta">
                  <span className="garden-brand-mark" aria-hidden="true">
                    {brand.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <span className="garden-brand-name">{brand}</span>
                    <span className="garden-brand-sub">{tagline}</span>
                  </div>
                </div>

                {preview && (
                  <div
                    className={`garden-brand-preview ${
                      isStudioCutout ? "is-studio" : "is-photo"
                    }`}
                    aria-hidden="true"
                  >
                    <Image
                      src={preview}
                      alt={`${brand} product preview`}
                      fill
                      sizes="(min-width: 1024px) 120px, 96px"
                      className={
                        isStudioCutout
                          ? "object-contain p-1"
                          : "rounded-md object-cover"
                      }
                    />
                  </div>
                )}
              </Link>
            </StaggerItem>
          );
        })}
      </Stagger>
    </section>
  );
}

export function BrandRowSkeleton() {
  return (
    <section className="garden-wrap garden-block">
      <div className="mb-8 space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
    </section>
  );
}
