import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createUserToken,
  hashPassword,
  setUserSessionCookie,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { ensureDefaultAccounts } from "@/lib/seed";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  studioName: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export async function POST(req: NextRequest) {
  await ensureDefaultAccounts();

  const ip = getClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        studioName: parsed.data.studioName || null,
        phone: parsed.data.phone || null,
        email: parsed.data.email,
        passwordHash: hashPassword(parsed.data.password),
        role: "PHOTOGRAPHER",
        plan: "FREE_TRIAL",
        isActive: true,
      },
    });

    const token = createUserToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: "PHOTOGRAPHER",
    });
    await setUserSessionCookie(token);

    return NextResponse.json(
      {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          studioName: user.studioName,
          role: user.role,
          plan: user.plan,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Failed to register account" },
      { status: 500 }
    );
  }
}
