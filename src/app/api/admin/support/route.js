import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import { getSupportTicketsList } from "@/lib/adminOpsQueries";

export async function GET(request) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = request.nextUrl;
    const data = await getSupportTicketsList({
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "ALL",
      category: searchParams.get("category") || "ALL",
      page: searchParams.get("page") || 1,
      limit: searchParams.get("limit") || 15,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin Support GET Error]:", error);
    return NextResponse.json(
      { error: "Unable to load support tickets." },
      { status: 500 }
    );
  }
}