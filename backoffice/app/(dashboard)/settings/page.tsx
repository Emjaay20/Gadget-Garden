import type { Metadata } from "next";

import { StoreSettingsClient } from "@/components/store/store-settings-client";
import { api } from "@/lib/server/api";
import type { StoreCategory, StoreCoupon, StoreDeliveryZone } from "@/lib/types";

export const metadata: Metadata = { title: "Store Controls · Gadgets Garden" };

export default async function StoreSettingsPage() {
  const [couponsRes, zonesRes, categoriesRes] = await Promise.all([
    api<{ data: StoreCoupon[] }>("/store/coupons"),
    api<{ data: StoreDeliveryZone[] }>("/store/delivery-zones"),
    api<{ data: StoreCategory[] }>("/store/categories"),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Store Controls</h1>
        <p className="text-muted-foreground mt-0.5 text-sm">
          Manage promo codes, Lagos &amp; nationwide delivery fees, and store categories without touching code.
        </p>
      </div>

      <StoreSettingsClient
        initialCoupons={couponsRes.data}
        initialZones={zonesRes.data}
        initialCategories={categoriesRes.data}
      />
    </div>
  );
}
