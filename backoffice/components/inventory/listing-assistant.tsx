"use client";

import { useState } from "react";
import { ClipboardPaste, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseListing } from "@/lib/listing-import";

type Copy = { short_description: string; description: string };
type Suggestions = {
  images: string[];
  videos: string[];
  source: string | null;
  warnings: string[];
  copy: Copy | null;
};

type Props = {
  name: string;
  specs: Record<string, string>;
  onFill: (listing: ReturnType<typeof parseListing>) => void;
  onPhoto: (url: string) => void;
  onVideo: (url: string) => void;
  onCopy: (copy: Copy) => void;
  selected: string[];
  video: string;
  disabled: boolean;
};

export function ListingAssistant({ name, specs, onFill, onPhoto, onVideo, onCopy, selected, video, disabled }: Props) {
  const [message, setMessage] = useState("");
  const [source, setSource] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, setPending] = useState(false);
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const [result, setResult] = useState<{ key: string; data: Suggestions } | null>(null);
  const key = JSON.stringify([name, specs, source]);
  const data = result?.key === key ? result.data : null;

  function fill(text: string) {
    const draft = parseListing(text);
    if (!draft.name && !draft.processor && !draft.storageGb && !draft.ramGb && !draft.price) {
      setFeedback("Copy a model name or a device listing first.");
      return;
    }
    if (name && draft.name && name.trim().toLowerCase() !== draft.name.toLowerCase()) {
      setFeedback("The model differs. Check the product name before importing another listing.");
      return;
    }
    onFill(draft);
    setFeedback(["Check the fields below. Existing entries are kept.", ...draft.warning].join(" "));
  }

  async function readClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.length > 5000) {
        setFeedback("Copy one listing at a time, up to 5,000 characters.");
        return;
      }
      setMessage(text);
      fill(text);
    } catch {
      setFeedback("Clipboard access unavailable. Paste the listing in the box and choose Fill fields.");
    }
  }

  async function suggest() {
    setPending(true);
    setFailedPhotos([]);
    setFeedback("");
    setResult(null);
    try {
      const response = await fetch("/admin/api/inventory/listing-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, specs, source: source.trim() || undefined }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.message || "Please check the model and source.");
      setResult({ key, data: json.data });
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : "Lookup failed. Your draft is safe.");
    } finally {
      setPending(false);
    }
  }

  return (
    <fieldset disabled={disabled || pending} className="min-w-0 space-y-3 rounded-xl border bg-muted/20 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-semibold" htmlFor="listing-message">Start with a listing</label>
        <Button type="button" size="sm" variant="outline" onClick={readClipboard}>
          <ClipboardPaste /> Fill from clipboard
        </Button>
      </div>
      <Textarea id="listing-message" maxLength={5000} value={message}
        onChange={e => setMessage(e.target.value)}
        placeholder={"Paste one device here, e.g.\nAlienware M16 R2 · 16GB RAM / 1TB SSD · N2.4M"} />
      <div className="flex items-center gap-3">
        <Button type="button" size="sm" disabled={!message.trim()} onClick={() => fill(message)}>Fill fields</Button>
        <span className="text-xs text-muted-foreground">The message stays in this browser.</span>
      </div>
      {name.trim().length >= 3 && (
        <div className="space-y-2 border-t pt-3">
          <p className="font-medium break-words">{name}</p>
          <Input aria-label="Manufacturer page" placeholder="Manufacturer product link (optional)" value={source}
            onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
            onChange={e => setSource(e.target.value)} />
          <Button type="button" variant="secondary" size="sm" onClick={suggest}>
            {pending ? <Loader2 className="animate-spin" /> : <Search />}
            {pending ? "Looking up this model…" : "Find media & draft copy"}
          </Button>
          <p className="text-xs text-muted-foreground">Uses the model, specs and optional link. Check the exact model and image permissions before adding photos.</p>
        </div>
      )}
      <div role="status" className="space-y-1 text-xs text-muted-foreground">
        {feedback && <p>{feedback}</p>}
        {data?.warnings.map(w => <p key={w}>{w}</p>)}
      </div>
      {data?.source && <a className="underline" href={data.source} target="_blank" rel="noreferrer">View manufacturer page ↗</a>}
      {!!data?.images.length && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {data.images.map((url, i) => (
            <button key={url} type="button" className="rounded-lg border bg-background p-2 text-xs hover:border-primary"
              disabled={selected.includes(url) || failedPhotos.includes(url)} onClick={() => onPhoto(url)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt={`Model photo ${i + 1}`} src={url} referrerPolicy="no-referrer" className="h-20 w-full object-contain"
                onError={() => setFailedPhotos(prev => [...prev, url])} />
              {failedPhotos.includes(url) ? "Unavailable" : selected.includes(url) ? "Added" : "+ Add photo"}
            </button>
          ))}
        </div>
      )}
      {data?.videos.map((url, i) => (
        <div key={url} className="flex items-center justify-between gap-2">
          <a className="underline" href={url} target="_blank" rel="noreferrer">Preview video {i + 1} ↗</a>
          <Button type="button" variant="outline" size="sm" disabled={video === url} onClick={() => onVideo(url)}>
            {video === url ? "Selected" : video ? "Replace video" : "Use video"}
          </Button>
        </div>
      ))}
      {data?.copy && (
        <div className="space-y-2 rounded-lg border bg-background p-3">
          <p className="font-medium">Suggested search summary and description</p>
          <p>{data.copy.short_description}</p>
          <p className="text-muted-foreground">{data.copy.description}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => onCopy(data.copy!)}>Replace summary & description</Button>
        </div>
      )}
    </fieldset>
  );
}
