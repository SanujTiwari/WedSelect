import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateSecurePassword, getUserSession, hashPassword } from "@/lib/auth";
import { getEffectivePhotoLimit, getPlanInfo } from "@/lib/plans";

const createProjectSchema = z.object({
  brideName: z.string().trim().min(1, "Bride name is required").max(80),
  groomName: z.string().trim().min(1, "Groom name is required").max(80),
  weddingDate: z.string().trim().min(1, "Wedding date is required").max(40),
  eventName: z.string().trim().min(1, "Event name is required").max(120),
  clientId: z.string().trim().max(60).optional(),
  clientPassword: z.string().min(4).max(64).optional(),
  contactEmail: z.string().trim().email().optional().or(z.literal("")),
  contactPhone: z.string().trim().max(30).optional(),
  description: z.string().trim().max(1000).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
  selectionDeadline: z.string().optional().nullable(),
});

function slugifyPart(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "wedding";
}

export async function GET() {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
  });
  if (!user || !user.isActive) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const maxPhotosPerProject = getEffectivePhotoLimit(
    user.plan,
    user.customPhotoLimit
  );
  const planInfo = getPlanInfo(user.plan);

  const projects = await prisma.weddingProject.findMany({
    where: { photographerId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { photos: true },
      },
    },
  });

  const selectedCounts = await prisma.photo.groupBy({
    by: ["projectId"],
    where: {
      photographerId: user.id,
      isSelected: true,
    },
    _count: { _all: true },
  });

  const selectedMap = new Map<string, number>();
  for (const row of selectedCounts) {
    selectedMap.set(row.projectId, row._count._all);
  }

  let totalPhotos = 0;
  let totalSelected = 0;
  let activeClients = 0;
  let pendingSelections = 0;

  const enriched = projects.map((p) => {
    const total = p._count.photos;
    const selected = selectedMap.get(p.id) ?? 0;
    const remaining = Math.max(0, total - selected);
    const percent = total > 0 ? Math.round((selected / total) * 100) : 0;

    totalPhotos += total;
    totalSelected += selected;
    if (p.status === "ACTIVE") activeClients += 1;
    if (p.status === "ACTIVE" && total > 0 && selected === 0) {
      pendingSelections += 1;
    }

    return {
      id: p.id,
      brideName: p.brideName,
      groomName: p.groomName,
      weddingDate: p.weddingDate,
      eventName: p.eventName,
      clientId: p.clientId,
      gallerySlug: p.gallerySlug,
      contactEmail: p.contactEmail,
      contactPhone: p.contactPhone,
      description: p.description,
      status: p.status,
      selectionDeadline: p.selectionDeadline,
      lastClientActivityAt: p.lastClientActivityAt,
      createdAt: p.createdAt,
      totalPhotos: total,
      selectedPhotos: selected,
      remainingPhotos: remaining,
      selectionPercent: percent,
    };
  });

  const recentActivity = await prisma.activityLog.findMany({
    where: { photographerId: user.id },
    orderBy: { createdAt: "desc" },
    take: 15,
    include: {
      project: {
        select: { brideName: true, groomName: true, clientId: true },
      },
    },
  });

  return NextResponse.json({
    projects: enriched,
    summary: {
      totalProjects: projects.length,
      totalPhotos,
      totalSelected,
      pendingSelections,
      activeClients,
    },
    plan: {
      id: planInfo.id,
      name: planInfo.name,
      maxPhotosPerProject,
    },
    recentActivity,
  });
}

export async function POST(req: NextRequest) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid project details" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const yearMatch = d.weddingDate.match(/\d{4}/);
    const year = yearMatch ? yearMatch[0] : new Date().getFullYear().toString();

    let baseClientId = d.clientId
      ? d.clientId.toUpperCase().replace(/[^A-Z0-9_-]/g, "")
      : `${slugifyPart(d.brideName).toUpperCase()}-${slugifyPart(
          d.groomName
        ).toUpperCase()}-${year}`;

    if (baseClientId.length < 3) {
      baseClientId = `WED-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    }

    // Ensure unique clientId
    let clientId = baseClientId;
    const existingClient = await prisma.weddingProject.findUnique({
      where: { clientId },
    });
    if (existingClient) {
      clientId = `${baseClientId}-${crypto.randomInt(100, 999)}`;
    }

    const gallerySlug = `${slugifyPart(d.brideName)}-${slugifyPart(
      d.groomName
    )}-${crypto.randomBytes(2).toString("hex")}`;

    const plainPassword = d.clientPassword || generateSecurePassword(10);

    const project = await prisma.weddingProject.create({
      data: {
        photographerId: session.userId,
        brideName: d.brideName,
        groomName: d.groomName,
        weddingDate: d.weddingDate,
        eventName: d.eventName,
        clientId,
        gallerySlug,
        clientPasswordHash: hashPassword(plainPassword),
        contactEmail: d.contactEmail || null,
        contactPhone: d.contactPhone || null,
        description: d.description || null,
        status: d.status,
        selectionDeadline: d.selectionDeadline
          ? new Date(d.selectionDeadline)
          : null,
      },
    });

    await prisma.activityLog.create({
      data: {
        photographerId: session.userId,
        projectId: project.id,
        actorType: "PHOTOGRAPHER",
        action: "PROJECT_CREATED",
        details: `Created wedding project for ${d.brideName} & ${d.groomName} (${clientId})`,
      },
    });

    return NextResponse.json(
      {
        project,
        credentials: {
          clientId,
          clientPassword: plainPassword,
          gallerySlug,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create project error:", err);
    return NextResponse.json(
      { error: "Failed to create wedding project" },
      { status: 500 }
    );
  }
}
