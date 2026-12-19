import { api, ApiError } from "@/lib/server/api";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ reference: string }> },
) {
  const { reference } = await params;
  const body = await request.json().catch(() => ({}));

  try {
    const result = await api(`/orders/${encodeURIComponent(reference)}/notes`, {
      method: "POST",
      body,
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { message: error.message, errors: error.errors },
        { status: error.status },
      );
    }
    return Response.json({ message: "Could not add order note." }, { status: 500 });
  }
}
