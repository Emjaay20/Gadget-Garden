import { api, ApiError } from "@/lib/server/api";

const ALLOWED = new Set(["coupons", "delivery-zones", "categories"]);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ resource: string; id: string }> },
) {
  const { resource, id } = await params;
  if (!ALLOWED.has(resource)) {
    return Response.json({ message: "Not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));

  try {
    const result = await api(`/store/${resource}/${encodeURIComponent(id)}`, {
      method: "PATCH",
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
    return Response.json({ message: "Failed to update item." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ resource: string; id: string }> },
) {
  const { resource, id } = await params;
  if (!ALLOWED.has(resource)) {
    return Response.json({ message: "Not found." }, { status: 404 });
  }

  try {
    const result = await api(`/store/${resource}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { message: error.message, errors: error.errors },
        { status: error.status },
      );
    }
    return Response.json({ message: "Failed to delete item." }, { status: 500 });
  }
}
