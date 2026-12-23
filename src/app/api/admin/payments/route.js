import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import { getPaymentsList } from "@/lib/adminQueries";

export async function GET(request) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = request.nextUrl;
    const data = await getPaymentsList({
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "ALL",
      method: searchParams.get("method") || "ALL",
      page: searchParams.get("page") || 1,
      limit: searchParams.get("limit") || 15,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin Payments GET Error]:", error);
    return NextResponse.json(
      { error: "Unable to load payments list." },
      { status: 500 }
    );
  }
}