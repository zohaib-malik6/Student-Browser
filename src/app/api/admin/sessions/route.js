import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import {
  getBrowserSessionsList,
  getLegacySessionsList,
} from "@/lib/adminOpsQueries";

export async function GET(request) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = request.nextUrl;
    const kind = searchParams.get("kind") === "legacy" ? "legacy" : "browser";
    const params = {
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "ALL",
      page: searchParams.get("page") || 1,
      limit: searchParams.get("limit") || 15,
    };

    const data =
      kind === "legacy"
        ? await getLegacySessionsList(params)
        : await getBrowserSessionsList(params);

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin Sessions GET Error]:", error);
    return NextResponse.json(
      { error: "Unable to load sessions list." },
      { status: 500 },
    );
  }
}
