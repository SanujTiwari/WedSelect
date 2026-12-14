import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";
import {
  computeSha256,
  processAndStorePhoto,
  validateUploadFile,
} from "@/lib/storage";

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
    prisma.user.findUnique({
      where: { id: session.userId },
    }),
  ]);

  if (!project || !user || !user.isActive) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const maxLimit = getEffectivePhotoLimit(user.plan, user.customPhotoLimit);
  const planInfo = getPlanInfo(user.plan);

  const currentCount = await prisma.photo.count({
    where: { projectId: project.id },
  });

  if (maxLimit !== null && currentCount >= maxLimit) {
    return NextResponse.json(
      {
        error: `Upload limit reached (${currentCount}/${maxLimit} photos on ${planInfo.name}). Upgrade your plan to upload more photographs.`,
        code: "LIMIT_REACHED",
      },
      { status: 403 }
    );
  }

  let batchId: string | null = null;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const rawBatchId = formData.get("batchId");
    const rawEventId = formData.get("eventId");
    if (typeof rawBatchId === "string" && rawBatchId.trim()) {
      batchId = rawBatchId.trim();
    }
    const eventId =
      typeof rawEventId === "string" && rawEventId.trim()
        ? rawEventId.trim()
        : null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    const validation = validateUploadFile(buffer, file.name, file.type);
    if (!validation.valid) {
      if (batchId) {
        await prisma.uploadBatch
          .update({
            where: { id: batchId },
            data: { failedCount: { increment: 1 } },
          })
          .catch(() => {});
      }
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const sha256 = computeSha256(buffer);

    // Duplicate detection within this project
    const duplicate = await prisma.photo.findUnique({
      where: {
        projectId_sha256: {
          projectId: project.id,
          sha256,
        },
      },
      select: { id: true, photoNumber: true, originalFilename: true },
    });

    if (duplicate) {
      if (batchId) {
        await prisma.uploadBatch
          .update({
            where: { id: batchId },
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

    // Store original unchanged + generate thumbnail & preview
    const stored = await processAndStorePhoto({
      photographerId: session.userId,
      projectId: project.id,
      buffer,
      ext: validation.ext,
      filename: file.name,
      mimeType: validation.detectedMime,
    });

    // Assign sequential photoNumber and insert atomically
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
          originalFilename: file.name,
          mimeType: validation.detectedMime,
          fileSize: buffer.length,
          sha256,
          width: stored.width,
          height: stored.height,
          originalPath: stored.originalPath,
          previewPath: stored.previewPath,
          thumbPath: stored.thumbPath,
          uploadBatchId: batchId,
          eventId,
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

      if (batchId) {
        await tx.uploadBatch
          .update({
            where: { id: batchId },
            data: { uploadedCount: { increment: 1 } },
          })
          .catch(() => {});
      }

      return photo;
    });

    return NextResponse.json({ status: "uploaded", photo: created }, { status: 201 });
  } catch (err) {
    console.error("Photo upload error:", err);
    if (batchId) {
      await prisma.uploadBatch
        .update({
          where: { id: batchId },
          data: { failedCount: { increment: 1 } },
        })
        .catch(() => {});
    }
    return NextResponse.json(
      { error: "Failed to process and store photograph" },
      { status: 500 }
    );
  }
}
