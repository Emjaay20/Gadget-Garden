"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  ChartLine,
  ExternalLink,
  Handshake,
  History,
  LogOut,
  Package,
  ScrollText,
  SlidersHorizontal,
  UserCheck,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ProfileDialog } from "@/components/profile/profile-dialog";
import type { Permission, StaffUser } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The dashboard's top bar.
 *
 * Links are filtered by the signed-in user's permissions. That is presentation,
 * not security — every route is enforced server-side too. Hiding them is about
 * not offering a receptionist a page that will only 403 at them.
 */
const LINKS: Array<{
  href: string;
  label: string;
  icon: typeof Package;
  requires: Permission;
}> = [
  { href: "/orders", label: "Orders", icon: Package, requires: "orders.view" },
  { href: "/customers", label: "Customers", icon: UserCheck, requires: "customers.view" },
  { href: "/offers", label: "Negotiations", icon: Handshake, requires: "offers.manage" },
  { href: "/inventory", label: "Inventory", icon: Boxes, requires: "inventory.view" },
  { href: "/ledger", label: "Stock ledger", icon: ScrollText, requires: "inventory.view" },
  { href: "/settings", label: "Store", icon: SlidersHorizontal, requires: "inventory.manage" },
  { href: "/staff", label: "Staff", icon: Users, requires: "staff.manage" },
  // Owner-only: margin exposes what the business paid.
  { href: "/reports", label: "Sales", icon: ChartLine, requires: "reports.view" },
  { href: "/audit-logs", label: "Audit trail", icon: History, requires: "audit.view" },
];

export function DashboardNav({ user }: { user: StaffUser }) {
  const pathname = usePathname();
  const router = useRouter();

  const visible = LINKS.filter((link) => user.permissions.includes(link.requires));

  async function signOut() {
    await fetch("/admin/api/logout", { method: "POST" });
    router.refresh();
    router.push("/login");
  }

  return (
    <header className="bg-background/95 sticky top-0 z-40 border-b backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-5 px-4 sm:px-6">
        <Link href="/orders" className="shrink-0 leading-none">
          <span className="block text-[17px] font-bold tracking-[-0.04em] text-foreground">
            Gadgets <span className="text-[#30604e]">Garden</span>
          </span>
          <span className="mt-1 block text-[9px] font-semibold tracking-[0.22em] text-[#89662e] uppercase">
            Backoffice
          </span>
        </Link>

        <nav
          aria-label="Backoffice navigation"
          className="flex items-center gap-1 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visible.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);

            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-foreground hidden items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors lg:inline-flex"
            title="Open customer storefront"
          >
            Storefront
            <ExternalLink className="size-3" />
          </a>
          <ProfileDialog user={user} />
          <Button variant="ghost" size="sm" onClick={signOut} aria-label="Sign out">
            <LogOut className="size-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}
