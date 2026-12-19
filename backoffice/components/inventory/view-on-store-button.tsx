"use client";

import { ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import { storefrontPath } from "@/lib/storefront-url";

export function ViewOnStoreButton({
  slug,
  variant = "button",
}: {
  slug: string;
  variant?: "button" | "icon";
}) {
  const openStorefront = () => {
    window.open(
      storefrontPath(`/product/${encodeURIComponent(slug)}`),
      "_blank",
      "noopener,noreferrer",
    );
  };

  if (variant === "icon") {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        title="View on storefront"
        aria-label="View product on storefront"
        onClick={openStorefront}
      >
        <ExternalLink className="size-3.5" />
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="gap-1.5"
      onClick={openStorefront}
    >
      <ExternalLink className="size-3.5" />
      View on store
    </Button>
  );
}
