import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import { getUsersList } from "@/lib/adminQueries";

export async function GET(request) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = request.nextUrl;
    const data = await getUsersList({
      search: searchParams.get("search") || "",
      role: searchParams.get("role") || "ALL",
      page: searchParams.get("page") || 1,
      limit: searchParams.get("limit") || 15,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin Users GET Error]:", error);
    return NextResponse.json(
      { error: "Unable to load users list." },
      { status: 500 },
    );
  }
}
