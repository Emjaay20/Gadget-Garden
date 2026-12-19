"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const SAMPLE_CSV = [
  "name,brand,category,type,price,stock,processor,ram_gb,storage_gb,screen_size,warranty_months",
  'HP ProBook 450 G9,HP,business-laptop,unit,,0,Intel Core i5-1235U,16,512,15.6" FHD,6',
  'Anker 100W GaN Charger,Anker,accessories,stocked,42000,15,,,,,3',
].join("\n");

export function CsvImportDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [report, setReport] = useState<{
    message: string;
    errors?: string[];
  } | null>(null);

  function downloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gadgets-garden-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;

    setSubmitting(true);
    setReport(null);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/admin/api/inventory/import", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "CSV import failed.");
      }

      toast.success(json.message || "Products imported.");
      setReport({ message: json.message, errors: json.errors });
      setFile(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV import failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Upload className="size-4" />
          Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bulk import products (CSV)</DialogTitle>
          <DialogDescription>
            Upload a CSV spreadsheet to add multiple laptop models or accessories at once.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border border-dashed bg-muted/30 p-4 text-sm">
            <p className="font-medium">Required columns: <code className="text-xs">name, brand</code></p>
            <p className="text-muted-foreground mt-1 text-xs">
              Optional: <code>category, type (unit/stocked), price, stock, processor, ram_gb, storage_gb, screen_size, warranty_months</code>
            </p>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="mt-2 h-auto px-0 text-xs"
              onClick={downloadTemplate}
            >
              <Download className="mr-1 size-3.5" />
              Download sample CSV template
            </Button>
          </div>

          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full rounded-lg border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1 file:text-xs file:font-medium file:text-primary-foreground"
            required
          />

          {report && (
            <div className="rounded-lg border bg-muted/40 p-3 text-xs">
              <p className="font-medium text-foreground">{report.message}</p>
              {report.errors && report.errors.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
                  {report.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={!file || submitting}>
              {submitting && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Import products
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
