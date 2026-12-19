import Link from "next/link";
import { Suspense } from "react";
import { Heart, MessageCircle } from "lucide-react";
import { AccountButton } from "@/components/layout/account-button";
import { CartButton } from "@/components/layout/cart-button";
import { SearchField } from "@/components/layout/search-field";
import { BUSINESS } from "@/lib/business";

export function SiteHeader() {
  return (
    <header className="garden-header">
      <div className="garden-wrap garden-bar">
        <Link
          href="/"
          className="garden-wordmark"
          aria-label="Gadgets Garden home"
        >
          Gadgets <span>Garden</span>
          <small>Hand-picked laptops</small>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/shop">Shop</Link>
          <Link href="/shop?category=gaming">Gaming</Link>
          <Link href="/shop?category=accessories">Accessories</Link>
          <Link href="/#visit">Visit us</Link>
        </nav>
        <Suspense fallback={<div className="garden-search" />}>
          <SearchField className="garden-search" />
        </Suspense>
        <div className="garden-tools">
          <AccountButton />
          <Link
            href="/wishlist"
            aria-label="Wishlist"
            className="hover:bg-accent grid size-9 place-items-center rounded-full"
          >
            <Heart size={18} />
          </Link>
          <CartButton />
          <a
            className="garden-button garden-contact"
            href={BUSINESS.whatsappUrl}
            target="_blank"
            rel="noopener"
          >
            <MessageCircle size={16} /> WhatsApp
          </a>
        </div>
      </div>
    </header>
  );
}
