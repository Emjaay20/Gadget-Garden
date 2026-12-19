import { api, ApiError } from "@/lib/server/api";

const ALLOWED = new Set(["coupons", "delivery-zones", "categories"]);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ resource: string }> },
) {
  const { resource } = await params;
  if (!ALLOWED.has(resource)) {
    return Response.json({ message: "Not found." }, { status: 404 });
  }

  try {
    const result = await api(`/store/${resource}`);
    return Response.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { message: error.message, errors: error.errors },
        { status: error.status },
      );
    }
    return Response.json({ message: "Failed to load store data." }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ resource: string }> },
) {
  const { resource } = await params;
  if (!ALLOWED.has(resource)) {
    return Response.json({ message: "Not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));

  try {
    const result = await api(`/store/${resource}`, { method: "POST", body });
    return Response.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { message: error.message, errors: error.errors },
        { status: error.status },
      );
    }
    return Response.json({ message: "Failed to save item." }, { status: 500 });
  }
}
