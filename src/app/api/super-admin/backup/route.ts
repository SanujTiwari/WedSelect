import { NextResponse } from "next/server";
import { createDatabaseBackup } from "@/lib/db";
import { getUserSession } from "@/lib/auth";

export async function POST() {
  const session = await getUserSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const backup = await createDatabaseBackup();
    return NextResponse.json({ backup });
  } catch (err) {
    console.error("Backup failed:", err);
    return NextResponse.json(
      { error: "Failed to create database backup" },
      { status: 500 }
    );
  }
}
