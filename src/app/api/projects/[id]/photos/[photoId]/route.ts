import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSignedDownloadToken, getUserSession } from "@/lib/auth";
import { safeDeleteFile } from "@/lib/storage";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; photoId: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: projectId, photoId } = await context.params;
  const photo = await prisma.photo.findFirst({
    where: {
      id: photoId,
      projectId,
      photographerId: session.userId,
    },
  });

  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  await prisma.photo.delete({ where: { id: photo.id } });
  await Promise.all([
    safeDeleteFile(photo.originalPath),
    safeDeleteFile(photo.previewPath),
    safeDeleteFile(photo.thumbPath),
  ]);

  return NextResponse.json({ ok: true });
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string; photoId: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: projectId, photoId } = await context.params;
  const photo = await prisma.photo.findFirst({
    where: {
      id: photoId,
      projectId,
      photographerId: session.userId,
    },
    select: { id: true, projectId: true },
  });

  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const token = createSignedDownloadToken(
    {
      kind: "MEDIA",
      resourceId: photo.id,
      projectId: photo.projectId,
      variant: "original",
    },
    15 * 60 * 1000
  );

  return NextResponse.json({
    downloadUrl: `/api/media/${photo.id}?variant=original&download=1&token=${encodeURIComponent(
      token
    )}`,
    expiresInSeconds: 900,
  });
}
