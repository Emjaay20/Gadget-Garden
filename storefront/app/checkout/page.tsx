import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutForm } from "@/components/shop/checkout-form";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { BUSINESS } from "@/lib/business";
import { getCheckoutOptions, getDeliveryZones } from "@/lib/api";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Checkout</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Payment is completed before dispatch — we do not offer pay on delivery.
      </p>

      <Suspense fallback={<Skeleton className="mt-8 h-96 rounded-xl" />}>
        <Zones />
      </Suspense>
    </div>
  );
}

async function Zones() {
  const options = await getCheckoutOptions();
  if (!options.enabled)
    return (
      <section className="my-8 space-y-5 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-semibold">Order with the store</h2>
        <p>
          Online payments are not available yet. Your cart is saved on this
          device. No order or reservation has been made.
        </p>
        <div className="flex flex-wrap items-center gap-5">
          <a href={BUSINESS.whatsappUrl} className="garden-button">
            Contact us on WhatsApp
          </a>
          <Link href="/cart" className="garden-link">
            Return to cart
          </Link>
        </div>
      </section>
    );
  const zones = await getDeliveryZones();

  return <CheckoutForm options={options} zones={zones} />;
}
