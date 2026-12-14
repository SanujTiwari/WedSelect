import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getClientSession,
  getUserSession,
  verifySignedDownloadToken,
} from "@/lib/auth";
import { resolveStoragePath } from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  const { photoId } = await context.params;
  const { searchParams } = new URL(req.url);
  const variant = (searchParams.get("variant") || "thumb") as
    | "thumb"
    | "preview"
    | "original";
  const download = searchParams.get("download") === "1";
  const token = searchParams.get("token");

  const photo = await prisma.photo.findUnique({
    where: { id: photoId },
    include: {
      project: { select: { status: true } },
    },
  });

  if (!photo) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let authorized = false;

  // 1. Check signed expiring token
  if (token) {
    const payload = verifySignedDownloadToken(token);
    if (
      payload &&
      payload.kind === "MEDIA" &&
      payload.resourceId === photo.id &&
      payload.projectId === photo.projectId &&
      (!payload.variant || payload.variant === variant)
    ) {
      authorized = true;
    }
  }

  // 2. Check photographer / super admin session
  if (!authorized) {
    const userSession = await getUserSession();
    if (
      userSession &&
      (userSession.userId === photo.photographerId ||
        userSession.role === "SUPER_ADMIN")
    ) {
      authorized = true;
    }
  }

  // 3. Check client session (clients can view thumb & preview of their active project)
  if (!authorized && variant !== "original") {
    const clientSession = await getClientSession();
    if (
      clientSession &&
      clientSession.projectId === photo.projectId &&
      photo.project.status === "ACTIVE"
    ) {
      authorized = true;
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const relPath =
    variant === "original"
      ? photo.originalPath
      : variant === "preview"
      ? photo.previewPath
      : photo.thumbPath;

  if (relPath.startsWith("http://") || relPath.startsWith("https://")) {
    let targetUrl = relPath;
    if (download && targetUrl.includes("/image/upload/")) {
      targetUrl = targetUrl.replace(
        "/image/upload/",
        "/image/upload/fl_attachment/"
      );
    }
    return NextResponse.redirect(targetUrl, {
      status: 302,
      headers: {
        "Cache-Control":
          variant === "original"
            ? "private, no-store"
            : "private, max-age=3600",
      },
    });
  }

  let absPath: string;
  try {
    absPath = resolveStoragePath(relPath);
  } catch {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  if (!fs.existsSync(absPath)) {
    return NextResponse.json({ error: "File missing" }, { status: 404 });
  }

  const stat = fs.statSync(absPath);
  const fileBuffer = await fs.promises.readFile(absPath);

  const contentType = variant === "original" ? photo.mimeType : "image/webp";
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(stat.size),
    "Cache-Control":
      variant === "original"
        ? "private, no-store"
        : "private, max-age=86400, immutable",
  };

  if (download) {
    const safeName = path.basename(photo.originalFilename).replace(/"/g, "");
    headers["Content-Disposition"] = `attachment; filename="${safeName}"`;
  }

  return new NextResponse(fileBuffer, { status: 200, headers });
}
