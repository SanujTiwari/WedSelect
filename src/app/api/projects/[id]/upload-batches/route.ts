import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";

const createBatchSchema = z.object({
  totalFiles: z.number().int().min(1).max(10000),
});

const updateBatchSchema = z.object({
  batchId: z.string().min(1),
  status: z.enum(["COMPLETED", "CANCELLED", "PARTIAL"]),
});

export async function POST(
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

  const body = await req.json();
  const parsed = createBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid batch request" }, { status: 400 });
  }

  const batch = await prisma.uploadBatch.create({
    data: {
      projectId: project.id,
      photographerId: session.userId,
      totalFiles: parsed.data.totalFiles,
      status: "IN_PROGRESS",
    },
  });

  return NextResponse.json({ batch }, { status: 201 });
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
  const body = await req.json();
  const parsed = updateBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid batch update" }, { status: 400 });
  }

  const batch = await prisma.uploadBatch.findFirst({
    where: {
      id: parsed.data.batchId,
      projectId: id,
      photographerId: session.userId,
    },
  });

  if (!batch) {
    return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  }

  const updated = await prisma.uploadBatch.update({
    where: { id: batch.id },
    data: {
      status: parsed.data.status,
      completedAt: new Date(),
    },
  });

  await prisma.activityLog.create({
    data: {
      photographerId: session.userId,
      projectId: id,
      actorType: "PHOTOGRAPHER",
      action: "PHOTOS_UPLOADED",
      details: `Upload batch ${parsed.data.status.toLowerCase()}: ${updated.uploadedCount} uploaded, ${updated.duplicateCount} duplicates, ${updated.failedCount} failed`,
    },
  });

  return NextResponse.json({ batch: updated });
}
