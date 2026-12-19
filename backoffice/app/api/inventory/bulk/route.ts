import { api, ApiError } from "@/lib/server/api";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));

  try {
    const result = await api("/inventory/bulk", { method: "POST", body });
    return Response.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { message: error.message, errors: error.errors },
        { status: error.status },
      );
    }
    return Response.json({ message: "Bulk action failed." }, { status: 500 });
  }
}
