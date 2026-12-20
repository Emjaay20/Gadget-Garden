import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { ConditionBadge } from "@/components/brand/condition-badge";
import { Reveal } from "@/components/motion/reveal";
import { ProductOverview } from "@/components/shop/product-overview";
import { ItemSpecifics } from "@/components/shop/item-specifics";
import { getProduct } from "@/lib/api";
import { CONDITION_LABEL, naira, specSummary } from "@/lib/format";
import { photosFor, productLink } from "@/lib/garden";

/**
 * `params` is a PROMISE in Next 16 — synchronous access was removed. The
 * generated `PageProps` helper types it correctly.
 */
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ unit?: string | string[] }>;
};

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) {
    return { title: "Not found" };
  }

  const { unit } = await searchParams;
  const requested = Array.isArray(unit) ? unit[0] : unit;
  const selected = product.units?.find((u) => u.sku === requested);
  if (requested && !selected && product.kind === "unit") {
    return {
      title: product.name + " — Unit unavailable",
      robots: { index: false },
    };
  }
  const price = selected
    ? naira(selected.price)
    : product.from_price
      ? `${product.price_is_from ? "From " : ""}${naira(product.from_price)}`
      : "Sold out";

  const specs = specSummary(selected?.specs ?? product.summary_specs);
  const state = selected?.condition ?? product.condition;
  const condition = state ? CONDITION_LABEL[state] : null;
  const warranty =
    product.warranty_months > 0
      ? `${product.warranty_months}-month warranty`
      : "Showroom warranty";

  const metaParts = [price, specs, condition, warranty].filter(Boolean);
  const summary =
    product.short_description && !specs
      ? `${price} · ${product.short_description}`
      : `${metaParts.join(" · ")}. Computer Village, Ikeja — nationwide delivery.`;

  const heroImage = photosFor(product, selected)[0];
  const ogImages = heroImage
    ? [
        {
          url: heroImage.url,
          alt: `${product.name} — ${price}`,
          width: 1200,
          height: 900,
        },
      ]
    : undefined;

  return {
    title: `${product.name} — ${price}`,
    description: summary,
    openGraph: {
      title: `${product.name} — ${price} | Gadgets Garden`,
      description: summary,
      type: "website",
      siteName: "Gadgets Garden",
      url: productLink(product.slug, selected?.sku),
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} — ${price} | Gadgets Garden`,
      description: summary,
      images: heroImage ? [heroImage.url] : undefined,
    },
  };
}

function YoutubeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

function getYouTubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i,
  );
  return match ? match[1] : null;
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) {
    notFound();
  }

  const youtubeVideoId = getYouTubeVideoId(product.youtube_url);

  return (
    <div className="garden-wrap py-8">
      <Breadcrumbs product={product} />

      <ProductOverview key={product.slug} product={product}>
        {product.brand && <p className="garden-label">{product.brand}</p>}

        <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em] text-balance sm:text-5xl">
          {product.name}
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {product.kind === "stocked" && product.condition && (
            <ConditionBadge condition={product.condition} />
          )}
          {product.properties &&
            product.properties.length > 0 &&
            product.properties.map((prop) => (
              <span
                key={prop}
                className="inline-flex items-center rounded-full bg-secondary/80 px-2.5 py-0.5 text-xs font-medium text-secondary-foreground border border-border"
              >
                {prop}
              </span>
            ))}
        </div>

        {product.short_description && (
          <p className="text-muted-foreground mt-4 text-pretty">
            {product.short_description}
          </p>
        )}
      </ProductOverview>

      <Reveal className="mt-14">
        <ItemSpecifics product={product} />
      </Reveal>

      {product.highlights.length > 0 && (
        <Reveal className="mt-20">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase">
            Highlights
          </h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {product.highlights.map((highlight) => (
              <li
                key={highlight}
                className="border-border rounded-xl border p-5 text-sm text-pretty"
              >
                {highlight}
              </li>
            ))}
          </ul>
        </Reveal>
      )}

      {youtubeVideoId && (
        <Reveal className="mt-20">
          <div className="flex items-center gap-2.5 mb-4">
            <YoutubeIcon className="size-5 text-red-600" />
            <h2 className="text-xs font-semibold tracking-[0.18em] uppercase">
              Video Review & Walkthrough
            </h2>
          </div>
          <div className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-2xl border border-border bg-black/5 shadow-md">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}`}
              title={`${product.name} Video Review`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="absolute inset-0 h-full w-full border-0"
            />
          </div>
        </Reveal>
      )}

      {product.description && (
        <Reveal className="mt-20">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase">
            Overview & Specifications
          </h2>
          <div className="mt-4 rounded-xl border border-border p-6 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
            {product.description}
          </div>
        </Reveal>
      )}
    </div>
  );
}

function Breadcrumbs({
  product,
}: {
  product: Awaited<ReturnType<typeof getProduct>>;
}) {
  if (!product) return null;

  return (
    <nav aria-label="Breadcrumb">
      <ol className="text-muted-foreground flex items-center gap-1.5 text-sm">
        <li>
          <Link
            href="/shop"
            className="hover:text-foreground transition-colors"
          >
            Shop
          </Link>
        </li>
        {product.category && (
          <>
            <ChevronRight aria-hidden className="size-3.5" />
            <li>
              <Link
                href={`/shop?category=${product.category.slug}`}
                className="hover:text-foreground transition-colors"
              >
                {product.category.name}
              </Link>
            </li>
          </>
        )}
        <ChevronRight aria-hidden className="size-3.5" />
        <li className="text-foreground truncate font-medium">{product.name}</li>
      </ol>
    </nav>
  );
}
