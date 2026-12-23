import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireAdminApi } from "@/lib/adminAuth";
import Payment from "@/models/Payment";

const RECEIPTS_DIR = path.resolve(
  process.cwd(),
  "public",
  "uploads",
  "receipts",
);
const SAFE_FILENAME_RX = /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i;
const URL_PREFIX = "/uploads/receipts/";

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(request, { params }) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid payment ID." }, { status: 400 });
  }

  try {
    const db = await connectDB();
    if (!db) {
      return NextResponse.json(
        { error: "Database is unavailable." },
        { status: 503 },
      );
    }

    const payment = await Payment.findById(id)
      .select("receiptUrl transactionId")
      .lean();

    if (!payment || !payment.receiptUrl) {
      return NextResponse.json(
        { error: "No receipt uploaded for this payment." },
        { status: 404 },
      );
    }

    const cleanUrl = String(payment.receiptUrl).split("?")[0].trim();
    if (!cleanUrl.startsWith(URL_PREFIX)) {
      return NextResponse.json(
        { error: "Unsupported receipt file location." },
        { status: 400 },
      );
    }

    const fileName = cleanUrl.slice(URL_PREFIX.length);
    if (!SAFE_FILENAME_RX.test(fileName)) {
      return NextResponse.json(
        { error: "Invalid receipt filename." },
        { status: 400 },
      );
    }

    const resolvedPath = path.resolve(RECEIPTS_DIR, fileName);
    if (!resolvedPath.startsWith(RECEIPTS_DIR + path.sep)) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    const ext = path.extname(fileName).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";

    let fileBuffer;
    try {
      fileBuffer = await readFile(resolvedPath);
    } catch (readErr) {
      if (readErr?.code === "ENOENT") {
        return NextResponse.json(
          { error: "Receipt file not found on server disk." },
          { status: 404 },
        );
      }
      throw readErr;
    }

    const isDownload = request.nextUrl.searchParams.get("download") === "1";
    const safeDownloadName = `receipt-${String(payment.transactionId || id)
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 40)}${ext}`;

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(fileBuffer.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": isDownload
          ? `attachment; filename="${safeDownloadName}"`
          : `inline; filename="${safeDownloadName}"`,
      },
    });
  } catch (error) {
    console.error("[Admin Receipt Stream Error]:", error);
    return NextResponse.json(
      { error: "Unable to load receipt image." },
      { status: 500 },
    );
  }
}
