import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import { getAdminOverviewData } from "@/lib/adminOverview";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const data = await getAdminOverviewData();
    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[Admin Overview API Error]:", error);
    return NextResponse.json(
      { error: "Unable to load admin overview metrics." },
      { status: 500 },
    );
  }
}
