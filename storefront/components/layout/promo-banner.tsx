"use client";

import { useSyncExternalStore, useState } from "react";
import { Check, Copy, X } from "lucide-react";

function subscribe(onChange: () => void) {
  window.addEventListener("gg-promo-dismissed", onChange);
  return () => window.removeEventListener("gg-promo-dismissed", onChange);
}

export function PromoBanner() {
  const isVisible = useSyncExternalStore(
    subscribe,
    () => !sessionStorage.getItem("gg_promo_dismissed"),
    () => true,
  );
  const [copied, setCopied] = useState(false);

  function handleDismiss() {
    sessionStorage.setItem("gg_promo_dismissed", "true");
    window.dispatchEvent(new Event("gg-promo-dismissed"));
  }

  function handleCopy() {
    navigator.clipboard.writeText("WELCOME5K");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!isVisible) return null;

  return (
    <div className="relative z-50 bg-[#153e32] px-7 py-2.5 text-center text-xs text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 sm:gap-3 flex-wrap">
        <span className="text-white">
          <strong>₦5,000 off</strong> your first laptop order over ₦150,000
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#ffe4b2] hover:bg-white/20 transition-colors"
          title="Click to copy code"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-400" />
              Copied!
            </>
          ) : (
            <>
              WELCOME5K
              <Copy className="size-2.5 opacity-70" />
            </>
          )}
        </button>

        <span className="hidden text-neutral-500 md:inline">•</span>
        <span className="hidden text-white/85 md:inline">
          Nationwide delivery · Pickup in Ikeja
        </span>

        <button
          type="button"
          onClick={handleDismiss}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white transition-colors"
          aria-label="Dismiss announcement"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
