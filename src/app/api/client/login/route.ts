import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  clearClientSessionCookie,
  createClientToken,
  setClientSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const clientLoginSchema = z.object({
  clientId: z.string().trim().min(2, "Client ID is required"),
  password: z.string().min(1, "Password is required"),
  gallerySlug: z.string().trim().optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`client-login:${ip}`, 25, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = clientLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const project = await prisma.weddingProject.findFirst({
      where: {
        clientId: parsed.data.clientId.toUpperCase(),
      },
    });

    if (
      !project ||
      (parsed.data.gallerySlug && project.gallerySlug !== parsed.data.gallerySlug) ||
      !verifyPassword(parsed.data.password, project.clientPasswordHash)
    ) {
      return NextResponse.json(
        { error: "Invalid Client ID or password" },
        { status: 401 }
      );
    }

    if (project.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "This wedding gallery is currently inactive. Please contact your photographer." },
        { status: 403 }
      );
    }

    await prisma.$transaction([
      prisma.weddingProject.update({
        where: { id: project.id },
        data: { lastClientActivityAt: new Date() },
      }),
      prisma.activityLog.create({
        data: {
          photographerId: project.photographerId,
          projectId: project.id,
          actorType: "CLIENT",
          action: "CLIENT_LOGIN",
          details: `${project.brideName} & ${project.groomName} (${project.clientId}) opened the gallery`,
        },
      }),
    ]);

    const token = createClientToken({
      projectId: project.id,
      photographerId: project.photographerId,
      clientId: project.clientId,
      gallerySlug: project.gallerySlug,
    });
    await setClientSessionCookie(token);

    return NextResponse.json({
      token,
      gallerySlug: project.gallerySlug,
      projectId: project.id,
      clientId: project.clientId,
    });
  } catch (err) {
    console.error("Client login error:", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}

export async function DELETE() {
  await clearClientSessionCookie();
  return NextResponse.json({ ok: true });
}
