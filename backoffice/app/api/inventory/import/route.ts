import { api, ApiError } from "@/lib/server/api";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const result = await api("/inventory/import", {
      method: "POST",
      body: formData,
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { message: error.message, errors: error.errors },
        { status: error.status },
      );
    }
    return Response.json({ message: "CSV import failed." }, { status: 500 });
  }
}
