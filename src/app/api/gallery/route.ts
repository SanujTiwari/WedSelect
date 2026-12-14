import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getClientSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getClientSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const project = await prisma.weddingProject.findUnique({
    where: { id: session.projectId },
    include: {
      photographer: {
        select: { name: true, studioName: true },
      },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
  }

  if (project.status !== "ACTIVE") {
    return NextResponse.json(
      { error: "This gallery has been deactivated by your photographer." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const tab = searchParams.get("tab") || "all"; // all | selected
  const search = (searchParams.get("search") || "").trim();
  const eventId = (searchParams.get("eventId") || "").trim();
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const limit = Math.min(100, Math.max(12, Number(searchParams.get("limit") || "60")));

  const wherePhoto: {
    projectId: string;
    isSelected?: boolean;
    eventId?: string;
    OR?: Array<{ originalFilename?: { contains: string }; photoNumber?: number }>;
  } = { projectId: project.id };

  if (tab === "selected") {
    wherePhoto.isSelected = true;
  }
  if (eventId) {
    wherePhoto.eventId = eventId;
  }

  if (search) {
    const num = Number(search.replace(/^#/, ""));
    wherePhoto.OR = [{ originalFilename: { contains: search } }];
    if (!Number.isNaN(num) && num > 0) {
      wherePhoto.OR.push({ photoNumber: num });
    }
  }

  const [totalPhotos, selectedCount, filteredTotal, photos, events, cartItems] =
    await Promise.all([
      prisma.photo.count({ where: { projectId: project.id } }),
      prisma.photo.count({ where: { projectId: project.id, isSelected: true } }),
      prisma.photo.count({ where: wherePhoto }),
      prisma.photo.findMany({
        where: wherePhoto,
        orderBy: { photoNumber: "asc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          photoNumber: true,
          originalFilename: true,
          width: true,
          height: true,
          isSelected: true,
          selectedAt: true,
          eventId: true,
        },
      }),
      prisma.weddingEvent.findMany({
        where: { projectId: project.id },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          name: true,
          _count: { select: { photos: true } },
        },
      }),
      prisma.photo.findMany({
        where: { projectId: project.id, isSelected: true },
        orderBy: { photoNumber: "asc" },
        select: {
          id: true,
          photoNumber: true,
          originalFilename: true,
          selectedAt: true,
        },
      }),
    ]);

  const deadlinePassed =
    project.selectionDeadline !== null &&
    project.selectionDeadline < new Date();

  return NextResponse.json({
    project: {
      id: project.id,
      brideName: project.brideName,
      groomName: project.groomName,
      weddingDate: project.weddingDate,
      eventName: project.eventName,
      clientId: project.clientId,
      gallerySlug: project.gallerySlug,
      description: project.description,
      selectionDeadline: project.selectionDeadline,
      deadlinePassed,
      maxSelections: project.maxSelections,
      minSelections: project.minSelections,
      allowUnselect: project.allowUnselect,
      allowClientDownload: project.allowClientDownload,
      isLocked: project.isLocked,
      submittedAt: project.submittedAt,
      submittedCount: project.submittedCount,
      studioName:
        project.photographer.studioName || project.photographer.name,
    },
    counts: {
      totalPhotos,
      selectedCount,
      remainingCount: Math.max(0, totalPhotos - selectedCount),
    },
    events,
    cartItems,
    pagination: {
      page,
      limit,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
      hasMore: page * limit < filteredTotal,
    },
    photos,
  });
}
