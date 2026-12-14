import fs from "node:fs";
import path from "node:path";
import { ZipArchive } from "archiver";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSignedDownloadToken, getUserSession } from "@/lib/auth";
import { ensureDir, resolveStoragePath } from "@/lib/storage";

const createJobSchema = z.object({
  type: z.enum(["SELECTED_ZIP", "ALL_ZIP"]).default("SELECTED_ZIP"),
});

async function runZipJobInBackground(jobId: string, projectId: string, type: string) {
  try {
    await prisma.downloadJob.update({
      where: { id: jobId },
      data: { status: "PROCESSING" },
    });

    const project = await prisma.weddingProject.findUnique({
      where: { id: projectId },
    });
    if (!project) throw new Error("Project not found");

    const photos = await prisma.photo.findMany({
      where: {
        projectId,
        ...(type === "SELECTED_ZIP" ? { isSelected: true } : {}),
      },
      orderBy: { photoNumber: "asc" },
    });

    if (photos.length === 0) {
      await prisma.downloadJob.update({
        where: { id: jobId },
        data: {
          status: "FAILED",
          error: "No photographs matched for export",
        },
      });
      return;
    }

    const zipRel = path.join(
      "zips",
      project.photographerId,
      project.id,
      `${jobId}.zip`
    );
    const zipAbs = resolveStoragePath(zipRel);
    await ensureDir(path.dirname(zipAbs));

    await new Promise<void>(async (resolve, reject) => {
      const output = fs.createWriteStream(zipAbs);
      const archive = new ZipArchive({ zlib: { level: 5 } });

      output.on("close", () => resolve());
      output.on("error", (err) => reject(err));
      archive.on("error", (err: Error) => reject(err));

      archive.pipe(output);

      const usedNames = new Set<string>();
      let processed = 0;

      for (const photo of photos) {
        try {
          const base = path.basename(photo.originalFilename);
          let entryName = `${String(photo.photoNumber).padStart(4, "0")}_${base}`;
          if (usedNames.has(entryName)) {
            const ext = path.extname(base);
            const stem = path.basename(base, ext);
            entryName = `${String(photo.photoNumber).padStart(4, "0")}_${stem}_${photo.id.slice(-4)}${ext}`;
          }
          usedNames.add(entryName);

          if (
            photo.originalPath.startsWith("http://") ||
            photo.originalPath.startsWith("https://")
          ) {
            const imgRes = await fetch(photo.originalPath);
            if (!imgRes.ok) continue;
            const buf = Buffer.from(await imgRes.arrayBuffer());
            archive.append(buf, { name: entryName });
            processed += 1;
          } else {
            const absPhoto = resolveStoragePath(photo.originalPath);
            if (!fs.existsSync(absPhoto)) continue;
            archive.file(absPhoto, { name: entryName });
            processed += 1;
          }
        } catch {
          // Skip unreadable file
        }
      }

      archive.finalize().then(() => {
        prisma.downloadJob
          .update({
            where: { id: jobId },
            data: { processedFiles: processed },
          })
          .catch(() => {});
      });
    });

    const stat = fs.statSync(zipAbs);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.downloadJob.update({
        where: { id: jobId },
        data: {
          status: "COMPLETED",
          processedFiles: photos.length,
          zipPath: zipRel.replace(/\\/g, "/"),
          zipSize: stat.size,
          expiresAt,
          completedAt: new Date(),
        },
      }),
      prisma.activityLog.create({
        data: {
          photographerId: project.photographerId,
          projectId: project.id,
          actorType: "PHOTOGRAPHER",
          action: "ZIP_GENERATED",
          details: `Generated ${
            type === "SELECTED_ZIP" ? "Selected Photos" : "All Photos"
          } ZIP archive (${photos.length} files)`,
        },
      }),
    ]);
  } catch (err) {
    console.error("Background ZIP job failed:", err);
    await prisma.downloadJob
      .update({
        where: { id: jobId },
        data: {
          status: "FAILED",
          error: err instanceof Error ? err.message : "ZIP creation failed",
        },
      })
      .catch(() => {});
  }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: projectId } = await context.params;
  const project = await prisma.weddingProject.findFirst({
    where: { id: projectId, photographerId: session.userId },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const jobs = await prisma.downloadJob.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const enriched = jobs.map((job) => {
    let downloadUrl: string | null = null;
    if (job.status === "COMPLETED" && job.zipPath) {
      const token = createSignedDownloadToken(
        {
          kind: "ZIP",
          resourceId: job.id,
          projectId: job.projectId,
        },
        30 * 60 * 1000
      );
      downloadUrl = `/api/downloads/${job.id}?token=${encodeURIComponent(token)}`;
    }
    return { ...job, downloadUrl };
  });

  return NextResponse.json({ jobs: enriched });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: projectId } = await context.params;
  const project = await prisma.weddingProject.findFirst({
    where: { id: projectId, photographerId: session.userId },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createJobSchema.safeParse(body);
  const type = parsed.success ? parsed.data.type : "SELECTED_ZIP";

  const count = await prisma.photo.count({
    where: {
      projectId: project.id,
      ...(type === "SELECTED_ZIP" ? { isSelected: true } : {}),
    },
  });

  if (count === 0) {
    return NextResponse.json(
      {
        error:
          type === "SELECTED_ZIP"
            ? "No selected photographs to package yet."
            : "No photographs uploaded yet.",
      },
      { status: 400 }
    );
  }

  const job = await prisma.downloadJob.create({
    data: {
      projectId: project.id,
      photographerId: session.userId,
      type,
      status: "PENDING",
      totalFiles: count,
      processedFiles: 0,
    },
  });

  // Fire and forget background ZIP creation
  void runZipJobInBackground(job.id, project.id, type);

  return NextResponse.json({ job }, { status: 202 });
}
