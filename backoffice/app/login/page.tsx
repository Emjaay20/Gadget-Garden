import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { api } from "@/lib/server/api";
import { getToken } from "@/lib/server/session";

export const metadata: Metadata = {
  title: "Sign in · Gadgets Garden",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  // Only redirect if the staff token is present AND still valid in the backend.
  // If the token has expired, been revoked, or is stale, we swallow the error
  // and display the login form so the user can sign in without a redirect loop.
  const token = await getToken();
  let hasValidSession = false;

  if (token) {
    try {
      await api("/me");
      hasValidSession = true;
    } catch {
      hasValidSession = false;
    }
  }

  if (hasValidSession) {
    redirect("/inventory");
  }

  return (
    <div className="grid min-h-svh place-items-center bg-background px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-8 shadow-[0_16px_40px_rgba(21,62,50,0.06)]">
        <div className="mb-7 text-center">
          <p className="text-[10px] font-semibold tracking-[0.24em] text-[#89662e] uppercase">
            Showroom Operations
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.04em] text-foreground">
            Gadgets <span className="text-[#30604e]">Garden</span>
          </h1>
          <p className="text-muted-foreground mt-1.5 text-sm">
            Sign in to manage orders, inventory, and offers.
          </p>
        </div>

        <LoginForm />
      </div>
    </div>
  );
}
