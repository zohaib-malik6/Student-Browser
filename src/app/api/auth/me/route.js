import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/sessionSecurity";

export async function GET() {
  const user = await requireAuthUser();
  return NextResponse.json({ user: user || null }, { status: 200 });
}