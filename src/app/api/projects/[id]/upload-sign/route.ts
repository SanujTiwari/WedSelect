import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";
import { getCloudinaryConfig, signCloudinaryParams } from "@/lib/cloudinary";

export async function POST(
  _req: NextRequest,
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

  const cfg = getCloudinaryConfig();
  if (!cfg) {
    return NextResponse.json({ mode: "local" });
  }

  const folder = `wedselect/${session.userId}/${project.id}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ folder, timestamp }, cfg.apiSecret);

  return NextResponse.json({
    mode: "cloudinary",
    cloudName: cfg.cloudName,
    apiKey: cfg.apiKey,
    folder,
    timestamp,
    signature,
  });
}
