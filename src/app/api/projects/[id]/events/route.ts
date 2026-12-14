import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";

const createEventSchema = z.object({
  name: z.string().trim().min(1, "Event name is required").max(60),
});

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

  const events = await prisma.weddingEvent.findMany({
    where: { projectId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { photos: true } } },
  });

  return NextResponse.json({ events });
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
  const parsed = createEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid event name" },
      { status: 400 }
    );
  }

  const existing = await prisma.weddingEvent.findUnique({
    where: { projectId_name: { projectId, name: parsed.data.name } },
  });
  if (existing) {
    return NextResponse.json({ event: existing });
  }

  const count = await prisma.weddingEvent.count({ where: { projectId } });
  const event = await prisma.weddingEvent.create({
    data: {
      projectId,
      name: parsed.data.name,
      sortOrder: count,
    },
  });

  return NextResponse.json({ event }, { status: 201 });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: projectId } = await context.params;
  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId");
  if (!eventId) {
    return NextResponse.json({ error: "eventId required" }, { status: 400 });
  }

  const project = await prisma.weddingProject.findFirst({
    where: { id: projectId, photographerId: session.userId },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  await prisma.weddingEvent.deleteMany({
    where: { id: eventId, projectId },
  });

  return NextResponse.json({ ok: true });
}
