import { api, ApiError } from "@/lib/server/api";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  try {
    return Response.json(await api("/inventory/listing-preview", { method: "POST", body }));
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ message: error.message }, { status: error.status });
    }
    return Response.json({ message: "Unable to prepare suggestions. Your draft is still available." }, { status: 503 });
  }
}
