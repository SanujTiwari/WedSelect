import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";
import { buildCloudinaryVariants } from "@/lib/cloudinary";

const registerSchema = z.object({
  secureUrl: z.string().url(),
  originalFilename: z.string().min(1).max(255),
  mimeType: z.string().default("image/jpeg"),
  fileSize: z.number().int().min(1),
  sha256: z.string().min(16).max(128),
  width: z.number().int().min(0).default(0),
  height: z.number().int().min(0).default(0),
  batchId: z.string().optional().nullable(),
  eventId: z.string().optional().nullable(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: projectId } = await context.params;
  const [project, user] = await Promise.all([
    prisma.weddingProject.findFirst({
      where: { id: projectId, photographerId: session.userId },
    }),
    prisma.user.findUnique({ where: { id: session.userId } }),
  ]);

  if (!project || !user || !user.isActive) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid photo payload" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const maxLimit = getEffectivePhotoLimit(user.plan, user.customPhotoLimit);
  const planInfo = getPlanInfo(user.plan);
  const currentCount = await prisma.photo.count({
    where: { projectId: project.id },
  });

  if (maxLimit !== null && currentCount >= maxLimit) {
    return NextResponse.json(
      {
        error: `Upload limit reached (${currentCount}/${maxLimit} photos on ${planInfo.name}).`,
        code: "LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  // Duplicate check
  const duplicate = await prisma.photo.findUnique({
    where: {
      projectId_sha256: {
        projectId: project.id,
        sha256: d.sha256,
      },
    },
    select: { id: true, photoNumber: true, originalFilename: true },
  });

  if (duplicate) {
    if (d.batchId) {
      await prisma.uploadBatch
        .update({
          where: { id: d.batchId },
          data: { duplicateCount: { increment: 1 } },
        })
        .catch(() => {});
    }
    return NextResponse.json({
      status: "duplicate",
      message: `Duplicate skipped (matches #${duplicate.photoNumber} ${duplicate.originalFilename})`,
      photo: duplicate,
    });
  }

  const variants = buildCloudinaryVariants(d.secureUrl);

  const created = await prisma.$transaction(async (tx) => {
    const latest = await tx.photo.findFirst({
      where: { projectId: project.id },
      orderBy: { photoNumber: "desc" },
      select: { photoNumber: true },
    });
    const nextNumber = (latest?.photoNumber ?? 0) + 1;

    const photo = await tx.photo.create({
      data: {
        projectId: project.id,
        photographerId: session.userId,
        photoNumber: nextNumber,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        fileSize: d.fileSize,
        sha256: d.sha256,
        width: d.width,
        height: d.height,
        originalPath: variants.originalUrl,
        previewPath: variants.previewUrl,
        thumbPath: variants.thumbUrl,
        uploadBatchId: d.batchId || null,
        eventId: d.eventId || null,
      },
      select: {
        id: true,
        photoNumber: true,
        originalFilename: true,
        fileSize: true,
        width: true,
        height: true,
        isSelected: true,
        createdAt: true,
      },
    });

    if (d.batchId) {
      await tx.uploadBatch
        .update({
          where: { id: d.batchId },
          data: { uploadedCount: { increment: 1 } },
        })
        .catch(() => {});
    }

    return photo;
  });

  return NextResponse.json({ status: "uploaded", photo: created }, { status: 201 });
}
