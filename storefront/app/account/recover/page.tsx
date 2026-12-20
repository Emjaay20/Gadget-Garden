"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { clearCustomerSession } from "@/lib/customer-auth";
import { BUSINESS } from "@/lib/business";

export default function RecoveryPage() {
  const [link, setLink] = useState<{ email: string; token: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const email = params.get("email"),
      token = params.get("token");
    if (email && token) {
      window.history.replaceState(null, "", window.location.pathname);
      queueMicrotask(() => setLink({ email, token }));
    }
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const path = link ? "reset-password" : "forgot-password";
      const result = await fetch("/api/customer/auth/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, ...link }),
      });
      const data = await result.json();
      if (!result.ok) {
        setError(
          data.errors?.password?.[0] ??
            data.message ??
            "Please try again later.",
        );
        return;
      }
      if (link) clearCustomerSession();
      setMessage(data.message);
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-md px-5 py-16">
      <p className="garden-label">Customer account</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">
        {link ? "Choose a new password" : "Forgot your password?"}
      </h1>
      {message ? (
        <p className="my-6" role="status">
          {message}
        </p>
      ) : (
        <form
          onSubmit={submit}
          className="my-6 space-y-5 rounded-xl border bg-card p-6"
        >
          {link ? (
            <>
              <label className="block text-sm">
                New password (at least 8 characters)
                <Input
                  className="mt-2"
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                />
              </label>
              <label className="block text-sm">
                Confirm new password
                <Input
                  className="mt-2"
                  type="password"
                  name="password_confirmation"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                />
              </label>
            </>
          ) : (
            <label className="block text-sm">
              Email used to sign in
              <Input
                className="mt-2"
                type="email"
                autoComplete="email"
                name="email"
                required
              />
            </label>
          )}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button className="h-11 w-full" disabled={busy}>
            {busy
              ? "Please wait…"
              : link
                ? "Save password"
                : "Email me a reset link"}
          </Button>
          {link && (
            <button
              className="garden-link"
              type="button"
              disabled={busy}
              onClick={() => {
                setLink(null);
                setError("");
              }}
            >
              Request another link
            </button>
          )}
        </form>
      )}
      <div className="flex justify-between">
        <Link className="garden-link" href="/account/login">
          Back to sign in
        </Link>
        <a className="garden-link" href={BUSINESS.whatsappUrl}>
          Contact the store
        </a>
      </div>
    </section>
  );
}
