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

  if (type === "print") {
    const rowsHtml = selectedPhotos
      .map(
        (p) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-family:monospace;">#${String(
          p.photoNumber
        ).padStart(4, "0")}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${p.originalFilename
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${p.width}×${p.height}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${Math.round(
          p.fileSize / 1024
        )} KB</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;">${
          p.selectedAt ? p.selectedAt.toLocaleString() : ""
        }</td>
      </tr>`
      )
      .join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Selection Report - ${project.brideName} &amp; ${project.groomName}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; max-width: 900px; margin: 32px auto; padding: 0 20px; }
    h1 { margin: 0 0 4px; font-size: 24px; }
    .meta { color: #4b5563; font-size: 13px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { text-align: left; background: #f9fafb; padding: 10px 12px; border-bottom: 2px solid #d1d5db; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;">
    <button onclick="window.print()" style="padding:8px 16px;background:#ea580c;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:600;">Print / Save as PDF</button>
  </div>
  <h1>WedSelect — Selection Report</h1>
  <div class="meta">
    <strong>Couple:</strong> ${project.brideName} &amp; ${project.groomName} &nbsp;|&nbsp;
    <strong>Event:</strong> ${project.eventName} &nbsp;|&nbsp;
    <strong>Wedding Date:</strong> ${project.weddingDate} &nbsp;|&nbsp;
    <strong>Client ID:</strong> ${project.clientId} &nbsp;|&nbsp;
    <strong>Total Selected:</strong> ${selectedPhotos.length}
  </div>
  <table>
    <thead>
      <tr>
        <th>Photo #</th>
        <th>Original Filename</th>
        <th>Dimensions</th>
        <th>Size</th>
        <th>Selected At</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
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
