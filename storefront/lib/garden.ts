import { BUSINESS } from "@/lib/business";
import { CONDITION_LABEL, naira, specSummary } from "@/lib/format";
import type { Product, ProductUnit, ProductImage } from "@/lib/types";

export function productLink(slug: string, sku?: string | null) {
  return (
    "/product/" +
    encodeURIComponent(slug) +
    (sku ? "?unit=" + encodeURIComponent(sku) : "")
  );
}

// Model-family references only. Inventory and unit photography take precedence.
const photos: Record<string, string> = {
  "hp-elitebook-840-g8": "hp-elitebook",
  "hp-pavilion-15": "hp-pavilion",
  "lenovo-thinkpad-x1-carbon-gen-9": "thinkpad",
  "apple-macbook-pro-14-m1-pro": "macbook-pro",
  "dell-latitude-7420": "dell-latitude",
  "alienware-x15-r1": "alienware-x15",
  "xps-13-9300": "dell-xps",
  "xps-9300": "dell-xps",
};

export const BRAND_REFERENCE_PHOTOS: Record<string, string> = {
  alienware: "/garden/alienware-x15.jpg",
  apple: "/garden/macbook-pro.jpg",
  dell: "/garden/dell-latitude.jpg",
  hp: "/garden/hp-elitebook.jpg",
  lenovo: "/garden/thinkpad.jpg",
};

export function photosFor(
  product: Product,
  unit?: ProductUnit,
): ProductImage[] {
  const actual = [...(unit?.images ?? []), ...product.images];
  if (actual.length) return actual;
  const photo = photos[product.slug];
  return photo
    ? [
        {
          id: "reference-" + product.slug,
          url: "/garden/" + photo + ".jpg",
          alt: product.name + " model reference",
          position: 0,
          type: "official_stock",
        },
      ]
    : [];
}

export function askAbout(product: Product, unit?: ProductUnit) {
  const price = unit?.price ?? product.from_price;
  const specs = unit?.specs ?? product.summary_specs;
  const condition = unit?.condition ?? product.condition;
  const detail = [
    product.name,
    unit?.sku,
    specSummary(specs),
    condition && CONDITION_LABEL[condition],
    unit?.grade && "Grade " + unit.grade,
    typeof specs?.battery_health === "number" &&
      specs.battery_health + "% battery health",
    price !== null &&
      (!unit && product.price_is_from ? "from " : "") + naira(price),
  ]
    .filter(Boolean)
    .join(" · ");
  const request = unit
    ? "Could you send photos and a video of this exact unit?"
    : "Is this available?";
  return (
    BUSINESS.whatsappUrl +
    "?text=" +
    encodeURIComponent(
      "Hello Gadgets Garden, I’m interested in " + detail + ". " + request,
    )
  );
}
