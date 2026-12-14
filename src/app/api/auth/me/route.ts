import { NextResponse } from "next/server";
import { clearUserSessionCookie, getUserSession } from "@/lib/auth";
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

export async function DELETE() {
  await clearUserSessionCookie();
  return NextResponse.json({ ok: true });
}
