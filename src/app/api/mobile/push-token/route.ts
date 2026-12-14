import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getClientSession, getUserSession } from "@/lib/auth";

const pushTokenSchema = z.object({
  expoToken: z.string().min(10).max(255),
  platform: z.enum(["android", "ios"]),
  enabled: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const userSession = await getUserSession();
  const clientSession = await getClientSession();

  if (!userSession && !clientSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = pushTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid push token" },
      { status: 400 }
    );
  }

  const actorType = userSession ? "PHOTOGRAPHER" : "CLIENT";
  const actorId = userSession ? userSession.userId : clientSession!.projectId;

  const record = await prisma.devicePushToken.upsert({
    where: { expoToken: parsed.data.expoToken },
    update: {
      actorType,
      actorId,
      platform: parsed.data.platform,
      enabled: parsed.data.enabled ?? true,
    },
    create: {
      actorType,
      actorId,
      platform: parsed.data.platform,
      expoToken: parsed.data.expoToken,
      enabled: parsed.data.enabled ?? true,
    },
  });

  return NextResponse.json({ ok: true, id: record.id });
}
