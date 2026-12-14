import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserSession, verifySignedDownloadToken } from "@/lib/auth";
import { resolveStoragePath } from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");

  const job = await prisma.downloadJob.findUnique({
    where: { id: jobId },
    include: {
      project: { select: { gallerySlug: true, photographerId: true } },
    },
  });

  if (!job || job.status !== "COMPLETED" || !job.zipPath) {
    return NextResponse.json({ error: "Archive not ready" }, { status: 404 });
  }

  let authorized = false;
  if (token) {
    const payload = verifySignedDownloadToken(token);
    if (
      payload &&
      payload.kind === "ZIP" &&
      payload.resourceId === job.id &&
      payload.projectId === job.projectId
    ) {
      authorized = true;
    }
  }

  if (!authorized) {
    const session = await getUserSession();
    if (
      session &&
      (session.userId === job.photographerId || session.role === "SUPER_ADMIN")
    ) {
      authorized = true;
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const absPath = resolveStoragePath(job.zipPath);
  if (!fs.existsSync(absPath)) {
    return NextResponse.json({ error: "Archive file expired or missing" }, { status: 404 });
  }

  const stat = fs.statSync(absPath);
  const stream = fs.createReadStream(absPath);
  const webStream = new ReadableStream({
    start(controller) {
      stream.on("data", (chunk) => controller.enqueue(chunk));
      stream.on("end", () => controller.close());
      stream.on("error", (err) => controller.error(err));
    },
    cancel() {
      stream.destroy();
    },
  });

  const safeSlug = job.project.gallerySlug.replace(/[^a-z0-9-_]/gi, "_");
  const filename = `${safeSlug}-${
    job.type === "SELECTED_ZIP" ? "selected" : "all"
  }-photos.zip`;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(stat.size),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
