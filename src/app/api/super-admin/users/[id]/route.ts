import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserSession } from "@/lib/auth";

const updateUserSchema = z.object({
  plan: z.enum(["FREE_TRIAL", "PRO", "STUDIO", "UNLIMITED"]).optional(),
  customPhotoLimit: z.number().int().min(1).max(100000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getUserSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update" },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.role !== "PHOTOGRAPHER") {
    return NextResponse.json({ error: "Photographer not found" }, { status: 404 });
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(parsed.data.plan !== undefined ? { plan: parsed.data.plan } : {}),
      ...(parsed.data.customPhotoLimit !== undefined
        ? { customPhotoLimit: parsed.data.customPhotoLimit }
        : {}),
      ...(parsed.data.isActive !== undefined
        ? { isActive: parsed.data.isActive }
        : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      plan: true,
      customPhotoLimit: true,
      isActive: true,
    },
  });

  return NextResponse.json({ user: updated });
}
