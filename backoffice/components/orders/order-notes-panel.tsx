"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function OrderNotesPanel({
  reference,
  initialNotes,
}: {
  reference: string;
  initialNotes: string | null;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [draft, setDraft] = useState("");
  const [visibility, setVisibility] = useState<"internal" | "customer">("internal");
  const [saving, setSaving] = useState(false);

  const lines = notes
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/admin/api/orders/${encodeURIComponent(reference)}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: draft.trim(), visibility }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Could not add note.");

      setNotes(json.data?.staff_note ?? "");
      setDraft("");
      toast.success("Order note saved.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add note.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border bg-card p-5 print:hidden">
      <h2 className="text-xs font-semibold tracking-[0.14em] uppercase">
        Order notes
      </h2>

      {lines.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {lines.map((line, i) => (
            <li
              key={i}
              className="rounded-lg border bg-muted/35 px-3 py-2 text-xs leading-relaxed text-foreground"
            >
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground mt-2 text-xs">
          No notes yet. Add courier waybill numbers, battery test notes, or pickup instructions.
        </p>
      )}

      <form onSubmit={submitNote} className="mt-4 space-y-2.5">
        <Textarea
          rows={2}
          placeholder="Add an internal note or courier tracking update…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="text-xs"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            aria-label="Note visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as "internal" | "customer")}
            className="h-8 rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="internal">Internal staff note</option>
            <option value="customer">Customer-visible note</option>
          </select>
          <Button type="submit" size="sm" className="h-8 text-xs" disabled={saving || !draft.trim()}>
            {saving ? (
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
            ) : (
              <MessageSquarePlus className="mr-1.5 size-3.5" />
            )}
            Add note
          </Button>
        </div>
      </form>
    </section>
  );
}
