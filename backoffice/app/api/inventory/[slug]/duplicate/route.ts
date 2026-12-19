import { api, ApiError } from "@/lib/server/api";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  try {
    const result = await api(`/inventory/${encodeURIComponent(slug)}/duplicate`, {
      method: "POST",
    });
    return Response.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { message: error.message, errors: error.errors },
        { status: error.status },
      );
    }
    return Response.json({ message: "Could not duplicate product." }, { status: 500 });
  }
}
