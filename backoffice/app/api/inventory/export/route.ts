import { getToken } from "@/lib/server/session";

const API_URL = process.env.API_URL ?? "http://localhost:8000/api";

export async function GET() {
  const token = await getToken();
  if (!token) {
    return Response.json({ message: "Unauthenticated." }, { status: 401 });
  }

  const upstream = await fetch(`${API_URL}/inventory/export`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  if (!upstream.ok) {
    return Response.json({ message: "Export failed." }, { status: upstream.status });
  }

  const csv = await upstream.text();
  const disposition =
    upstream.headers.get("content-disposition") ??
    'attachment; filename="gadgets-garden-inventory.csv"';

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": disposition,
    },
  });
}
