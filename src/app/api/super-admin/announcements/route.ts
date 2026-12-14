import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";

const announcementSchema = z.object({
  title: z.string().trim().min(2).max(120),
  message: z.string().trim().min(2).max(500),
});

export async function POST(req: NextRequest) {
  const session = await getUserSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = announcementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid announcement" },
      { status: 400 }
    );
  }

  const announcement = await prisma.platformAnnouncement.create({
    data: {
      title: parsed.data.title,
      message: parsed.data.message,
      isActive: true,
    },
  });

  return NextResponse.json({ announcement }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const session = await getUserSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await prisma.platformAnnouncement.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
