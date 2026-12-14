import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";

export async function GET() {
  const session = await getUserSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [users, totalProjects, totalPhotos, totalSelected, storageAgg, auditLogs, announcements] =
    await Promise.all([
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
      prisma.photo.aggregate({ _sum: { fileSize: true } }),
      prisma.activityLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          photographer: { select: { name: true, studioName: true } },
        },
      }),
      prisma.platformAnnouncement.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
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
      suspendedPhotographers: photographers.filter((p) => !p.isActive).length,
      trialAccounts: photographers.filter((p) => p.plan === "FREE_TRIAL").length,
      totalProjects,
      totalPhotos,
      totalSelected,
      totalStorageBytes: storageAgg._sum.fileSize ?? 0,
    },
    photographers,
    auditLogs,
    announcements,
  });
}
