import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";

export async function GET(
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

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "report"; // report | filenames

  const selectedPhotos = await prisma.photo.findMany({
    where: { projectId: project.id, isSelected: true },
    orderBy: { photoNumber: "asc" },
    select: {
      photoNumber: true,
      originalFilename: true,
      fileSize: true,
      width: true,
      height: true,
      selectedAt: true,
    },
  });

  const safeSlug = project.gallerySlug.replace(/[^a-z0-9-_]/gi, "_");

  if (type === "filenames") {
    const text = selectedPhotos.map((p) => p.originalFilename).join("\n");
    return new NextResponse(text, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}-selected-filenames.txt"`,
      },
    });
  }

  const header = [
    "Photo Number",
    "Original Filename",
    "Dimensions",
    "File Size (KB)",
    "Selected At",
  ].join(",");

  const rows = selectedPhotos.map((p) =>
    [
      `#${String(p.photoNumber).padStart(4, "0")}`,
      `"${p.originalFilename.replace(/"/g, '""')}"`,
      `${p.width}x${p.height}`,
      Math.round(p.fileSize / 1024),
      p.selectedAt ? p.selectedAt.toISOString() : "",
    ].join(",")
  );

  const csv = [
    `# WedSelect Selection Report - ${project.brideName} & ${project.groomName} (${project.eventName})`,
    `# Wedding Date: ${project.weddingDate} | Client ID: ${project.clientId} | Total Selected: ${selectedPhotos.length}`,
    header,
    ...rows,
  ].join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeSlug}-selection-report.csv"`,
    },
  });
}
