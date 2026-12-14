import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  clearUserSessionCookie,
  getUserSession,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";

export async function GET() {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      name: true,
      studioName: true,
      phone: true,
      role: true,
      plan: true,
      customPhotoLimit: true,
      isActive: true,
      createdAt: true,
    },
  });

  if (!user || !user.isActive) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const planInfo = getPlanInfo(user.plan);
  const maxPhotosPerProject = getEffectivePhotoLimit(
    user.plan,
    user.customPhotoLimit
  );

  return NextResponse.json({
    user: {
      ...user,
      planName: planInfo.name,
      maxPhotosPerProject,
    },
  });
}

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  studioName: z.string().trim().max(100).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export async function PATCH(req: NextRequest) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile data" },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.studioName !== undefined) {
    updateData.studioName = parsed.data.studioName || null;
  }
  if (parsed.data.phone !== undefined) {
    updateData.phone = parsed.data.phone || null;
  }

  if (parsed.data.newPassword) {
    if (
      !parsed.data.currentPassword ||
      !verifyPassword(parsed.data.currentPassword, user.passwordHash)
    ) {
      return NextResponse.json(
        { error: "Current password is incorrect" },
        { status: 400 }
      );
    }
    updateData.passwordHash = hashPassword(parsed.data.newPassword);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: updateData,
    select: {
      id: true,
      email: true,
      name: true,
      studioName: true,
      phone: true,
      role: true,
      plan: true,
    },
  });

  return NextResponse.json({ user: updated });
}

export async function DELETE() {
  await clearUserSessionCookie();
  return NextResponse.json({ ok: true });
}
