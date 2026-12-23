import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import { getApplicationsList } from "@/lib/adminQueries";

export async function GET(request) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = request.nextUrl;
    const data = await getApplicationsList({
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "ALL",
      page: searchParams.get("page") || 1,
      limit: searchParams.get("limit") || 15,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin Applications GET Error]:", error);
    return NextResponse.json(
      { error: "Unable to load applications list." },
      { status: 500 }
    );
  }
}