import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";

export async function POST(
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
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const result = await prisma.photo.updateMany({
    where: { projectId: project.id, isSelected: true },
    data: { isSelected: false, selectedAt: null },
  });

  await prisma.activityLog.create({
    data: {
      photographerId: session.userId,
      projectId: project.id,
      actorType: "PHOTOGRAPHER",
      action: "SELECTIONS_RESET",
      details: `Reset ${result.count} selected photograph(s) back to unselected`,
    },
  });

  return NextResponse.json({ ok: true, resetCount: result.count });
}
