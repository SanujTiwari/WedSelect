import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";

export async function GET() {
  const session = await getUserSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [users, totalProjects, totalPhotos, totalSelected] = await Promise.all([
    prisma.user.findMany({
      where: { role: "PHOTOGRAPHER" },
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { projects: true, photos: true },
        },
      },
    }),
    prisma.weddingProject.count(),
    prisma.photo.count(),
    prisma.photo.count({ where: { isSelected: true } }),
  ]);

  const photographers = users.map((u) => {
    const planInfo = getPlanInfo(u.plan);
    const limit = getEffectivePhotoLimit(u.plan, u.customPhotoLimit);
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      studioName: u.studioName,
      plan: u.plan,
      planName: planInfo.name,
      customPhotoLimit: u.customPhotoLimit,
      effectivePhotoLimit: limit,
      isActive: u.isActive,
      createdAt: u.createdAt,
      projectCount: u._count.projects,
      photoCount: u._count.photos,
    };
  });

  return NextResponse.json({
    metrics: {
      totalPhotographers: photographers.length,
      activePhotographers: photographers.filter((p) => p.isActive).length,
      totalProjects,
      totalPhotos,
      totalSelected,
    },
    photographers,
  });
}
