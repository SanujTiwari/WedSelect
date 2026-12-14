import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getClientSession } from "@/lib/auth";

const selectSchema = z.object({
  photoId: z.string().min(1),
  isSelected: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const session = await getClientSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = selectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const project = await prisma.weddingProject.findUnique({
      where: { id: session.projectId },
    });

    if (!project || project.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Gallery is inactive" },
        { status: 403 }
      );
    }

    if (project.selectionDeadline && project.selectionDeadline < new Date()) {
      return NextResponse.json(
        { error: "The selection deadline has passed. Please contact your photographer to extend it." },
        { status: 403 }
      );
    }

    const photo = await prisma.photo.findFirst({
      where: {
        id: parsed.data.photoId,
        projectId: project.id,
      },
    });

    if (!photo) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    const nextSelected =
      parsed.data.isSelected !== undefined
        ? parsed.data.isSelected
        : !photo.isSelected;

    await prisma.$transaction([
      prisma.photo.update({
        where: { id: photo.id },
        data: {
          isSelected: nextSelected,
          selectedAt: nextSelected ? new Date() : null,
        },
      }),
      prisma.weddingProject.update({
        where: { id: project.id },
        data: { lastClientActivityAt: new Date() },
      }),
      prisma.activityLog.create({
        data: {
          photographerId: project.photographerId,
          projectId: project.id,
          actorType: "CLIENT",
          action: nextSelected ? "PHOTO_SELECTED" : "PHOTO_UNSELECTED",
          details: `${nextSelected ? "Selected" : "Unselected"} photo #${photo.photoNumber} (${photo.originalFilename})`,
        },
      }),
    ]);

    const [totalPhotos, selectedCount] = await Promise.all([
      prisma.photo.count({ where: { projectId: project.id } }),
      prisma.photo.count({ where: { projectId: project.id, isSelected: true } }),
    ]);

    return NextResponse.json({
      photoId: photo.id,
      isSelected: nextSelected,
      selectedCount,
      totalPhotos,
    });
  } catch (err) {
    console.error("Selection toggle error:", err);
    return NextResponse.json(
      { error: "Failed to update selection" },
      { status: 500 }
    );
  }
}
