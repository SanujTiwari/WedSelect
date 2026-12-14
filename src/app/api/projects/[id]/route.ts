import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateSecurePassword, getUserSession, hashPassword } from "@/lib/auth";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";
import { safeDeleteFile } from "@/lib/storage";

const updateProjectSchema = z.object({
  brideName: z.string().trim().min(1).max(80).optional(),
  groomName: z.string().trim().min(1).max(80).optional(),
  weddingDate: z.string().trim().min(1).max(40).optional(),
  eventName: z.string().trim().min(1).max(120).optional(),
  contactEmail: z.string().trim().email().optional().or(z.literal("")).nullable(),
  contactPhone: z.string().trim().max(30).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  selectionDeadline: z.string().optional().nullable(),
  maxSelections: z.number().int().min(1).max(100000).nullable().optional(),
  minSelections: z.number().int().min(0).max(100000).nullable().optional(),
  allowUnselect: z.boolean().optional(),
  allowClientDownload: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  reopenSelection: z.boolean().optional(),
  resetClientPassword: z.boolean().optional(),
  newClientPassword: z.string().min(4).max(64).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const project = await prisma.weddingProject.findFirst({
    where: { id, photographerId: session.userId },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  const maxPhotosPerProject = user
    ? getEffectivePhotoLimit(user.plan, user.customPhotoLimit)
    : 500;
  const planInfo = getPlanInfo(user?.plan || "FREE_TRIAL");

  const { searchParams } = new URL(req.url);
  const filter = searchParams.get("filter") || "all"; // all | selected | unselected
  const search = (searchParams.get("search") || "").trim();
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const limit = Math.min(120, Math.max(12, Number(searchParams.get("limit") || "60")));

  const wherePhoto: {
    projectId: string;
    isSelected?: boolean;
    OR?: Array<{ originalFilename?: { contains: string }; photoNumber?: number }>;
  } = { projectId: project.id };

  if (filter === "selected") wherePhoto.isSelected = true;
  if (filter === "unselected") wherePhoto.isSelected = false;
  if (search) {
    const num = Number(search.replace(/^#/, ""));
    wherePhoto.OR = [{ originalFilename: { contains: search } }];
    if (!Number.isNaN(num) && num > 0) {
      wherePhoto.OR.push({ photoNumber: num });
    }
  }

  const [totalPhotos, selectedPhotos, filteredTotal, photos, uploadBatches, activities, downloadJobs, events, storageAgg] =
    await Promise.all([
      prisma.photo.count({ where: { projectId: project.id } }),
      prisma.photo.count({ where: { projectId: project.id, isSelected: true } }),
      prisma.photo.count({ where: wherePhoto }),
      prisma.photo.findMany({
        where: wherePhoto,
        orderBy: { photoNumber: "asc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          photoNumber: true,
          originalFilename: true,
          fileSize: true,
          width: true,
          height: true,
          isSelected: true,
          selectedAt: true,
          eventId: true,
          createdAt: true,
        },
      }),
      prisma.uploadBatch.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
      prisma.activityLog.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.downloadJob.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.weddingEvent.findMany({
        where: { projectId: project.id },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: { _count: { select: { photos: true } } },
      }),
      prisma.photo.aggregate({
        where: { projectId: project.id },
        _sum: { fileSize: true },
      }),
    ]);

  return NextResponse.json({
    project: {
      id: project.id,
      brideName: project.brideName,
      groomName: project.groomName,
      weddingDate: project.weddingDate,
      eventName: project.eventName,
      clientId: project.clientId,
      gallerySlug: project.gallerySlug,
      contactEmail: project.contactEmail,
      contactPhone: project.contactPhone,
      description: project.description,
      status: project.status,
      selectionDeadline: project.selectionDeadline,
      maxSelections: project.maxSelections,
      minSelections: project.minSelections,
      allowUnselect: project.allowUnselect,
      allowClientDownload: project.allowClientDownload,
      isLocked: project.isLocked,
      submittedAt: project.submittedAt,
      submittedCount: project.submittedCount,
      lastClientActivityAt: project.lastClientActivityAt,
      createdAt: project.createdAt,
    },
    stats: {
      totalPhotos,
      selectedPhotos,
      remainingPhotos: Math.max(0, totalPhotos - selectedPhotos),
      selectionPercent:
        totalPhotos > 0 ? Math.round((selectedPhotos / totalPhotos) * 100) : 0,
      maxPhotosPerProject,
      planName: planInfo.name,
      storageUsedBytes: storageAgg._sum.fileSize ?? 0,
    },
    pagination: {
      page,
      limit,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
    },
    photos,
    events,
    uploadBatches,
    activities,
    downloadJobs,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const project = await prisma.weddingProject.findFirst({
    where: { id, photographerId: session.userId },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = updateProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updateData: Record<string, unknown> = {};
    if (d.brideName !== undefined) updateData.brideName = d.brideName;
    if (d.groomName !== undefined) updateData.groomName = d.groomName;
    if (d.weddingDate !== undefined) updateData.weddingDate = d.weddingDate;
    if (d.eventName !== undefined) updateData.eventName = d.eventName;
    if (d.contactEmail !== undefined) updateData.contactEmail = d.contactEmail || null;
    if (d.contactPhone !== undefined) updateData.contactPhone = d.contactPhone || null;
    if (d.description !== undefined) updateData.description = d.description || null;
    if (d.status !== undefined) updateData.status = d.status;
    if (d.selectionDeadline !== undefined) {
      updateData.selectionDeadline = d.selectionDeadline
        ? new Date(d.selectionDeadline)
        : null;
    }
    if (d.maxSelections !== undefined) updateData.maxSelections = d.maxSelections;
    if (d.minSelections !== undefined) updateData.minSelections = d.minSelections;
    if (d.allowUnselect !== undefined) updateData.allowUnselect = d.allowUnselect;
    if (d.allowClientDownload !== undefined) {
      updateData.allowClientDownload = d.allowClientDownload;
    }
    if (d.isLocked !== undefined) updateData.isLocked = d.isLocked;
    if (d.reopenSelection) {
      updateData.isLocked = false;
      updateData.submittedAt = null;
      updateData.submittedCount = null;
    }

    let generatedPassword: string | undefined;
    if (d.resetClientPassword || d.newClientPassword) {
      generatedPassword = d.newClientPassword || generateSecurePassword(10);
      updateData.clientPasswordHash = hashPassword(generatedPassword);
    }

    const updated = await prisma.weddingProject.update({
      where: { id: project.id },
      data: updateData,
    });

    if (generatedPassword) {
      await prisma.activityLog.create({
        data: {
          photographerId: session.userId,
          projectId: project.id,
          actorType: "PHOTOGRAPHER",
          action: "PASSWORD_RESET",
          details: `Reset client gallery password for ${project.clientId}`,
        },
      });
    } else if (d.status && d.status !== project.status) {
      await prisma.activityLog.create({
        data: {
          photographerId: session.userId,
          projectId: project.id,
          actorType: "PHOTOGRAPHER",
          action: "STATUS_CHANGED",
          details: `Gallery status changed to ${d.status}`,
        },
      });
    }

    return NextResponse.json({
      project: {
        id: updated.id,
        status: updated.status,
        selectionDeadline: updated.selectionDeadline,
        brideName: updated.brideName,
        groomName: updated.groomName,
        eventName: updated.eventName,
      },
      ...(generatedPassword ? { newClientPassword: generatedPassword } : {}),
    });
  } catch (err) {
    console.error("Update project error:", err);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const project = await prisma.weddingProject.findFirst({
    where: { id, photographerId: session.userId },
    include: {
      photos: {
        select: { originalPath: true, previewPath: true, thumbPath: true },
      },
      downloadJobs: { select: { zipPath: true } },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  await prisma.weddingProject.delete({ where: { id: project.id } });

  for (const p of project.photos) {
    await Promise.all([
      safeDeleteFile(p.originalPath),
      safeDeleteFile(p.previewPath),
      safeDeleteFile(p.thumbPath),
    ]);
  }
  for (const j of project.downloadJobs) {
    await safeDeleteFile(j.zipPath);
  }

  return NextResponse.json({ ok: true });
}
