import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    const storageDir = path.resolve(process.cwd(), "storage");
    fs.mkdirSync(storageDir, { recursive: true });
    return NextResponse.json({
      status: "ok",
      database: "connected",
      storage: "ready",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Health check failed:", err);
    return NextResponse.json(
      { status: "error", message: "Service unhealthy" },
      { status: 500 }
    );
  }
}
