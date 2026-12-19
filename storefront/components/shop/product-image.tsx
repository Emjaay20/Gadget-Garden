import Image from "next/image";

import { Camera } from "lucide-react";
import type { ProductImage as ProductImageType } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PhotoRequest({ name }: { name: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center text-primary">
      <Camera className="size-8" strokeWidth={1.25} />
      <span className="text-xs font-medium">Photos on request</span>
      <span className="sr-only">{name}</span>
    </div>
  );
}
export function ProductImage({
  image,
  alt,
  className,
  sizes = "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw",
  priority = false,
}: {
  image?: ProductImageType | null;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  if (!image) {
    return (
      <div
        className={cn("bg-muted grid place-items-center", className)}
        role="img"
        aria-label={`${alt} — photos on request`}
      >
        <PhotoRequest name={alt} />
      </div>
    );
  }

  return (
    <Image
      src={image.url}
      alt={image.alt ?? alt}
      fill
      sizes={sizes}
      priority={priority}
      className={cn("object-contain", className)}
    />
  );
}
