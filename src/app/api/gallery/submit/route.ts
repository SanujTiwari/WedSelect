import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getClientSession } from "@/lib/auth";
import { notifyPhotographer } from "@/lib/notifications";

export async function POST() {
  const session = await getClientSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const project = await prisma.weddingProject.findUnique({
    where: { id: session.projectId },
    include: {
      photographer: { select: { email: true } },
    },
  });

  if (!project || project.status !== "ACTIVE") {
    return NextResponse.json({ error: "Gallery is inactive" }, { status: 403 });
  }

  if (project.isLocked && project.submittedAt) {
    return NextResponse.json({
      ok: true,
      submittedAt: project.submittedAt,
      submittedCount: project.submittedCount,
      isLocked: true,
    });
  }

  const selectedCount = await prisma.photo.count({
    where: { projectId: project.id, isSelected: true },
  });

  if (selectedCount === 0) {
    return NextResponse.json(
      { error: "Please select at least 1 photograph before submitting." },
      { status: 400 }
    );
  }

  if (project.minSelections && selectedCount < project.minSelections) {
    return NextResponse.json(
      {
        error: `Please select at least ${project.minSelections} photographs before submitting (currently ${selectedCount}).`,
      },
      { status: 400 }
    );
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.weddingProject.update({
      where: { id: project.id },
      data: {
        submittedAt: now,
        submittedCount: selectedCount,
        isLocked: true,
        lastClientActivityAt: now,
      },
    });
    await tx.activityLog.create({
      data: {
        photographerId: project.photographerId,
        projectId: project.id,
        actorType: "CLIENT",
        action: "SELECTION_SUBMITTED",
        details: `${project.brideName} & ${project.groomName} submitted final selection (${selectedCount} photos)`,
      },
    });
    return p;
  });

  await notifyPhotographer({
    photographerId: project.photographerId,
    projectId: project.id,
    type: "SELECTION_SUBMITTED",
    title: `Final Selection Submitted: ${project.brideName} & ${project.groomName}`,
    message: `${project.brideName} & ${project.groomName} (${project.clientId}) submitted their final selection of ${selectedCount} photographs.`,
    emailTo: project.photographer.email,
  });

  return NextResponse.json({
    ok: true,
    submittedAt: updated.submittedAt,
    submittedCount: updated.submittedCount,
    isLocked: updated.isLocked,
  });
}
