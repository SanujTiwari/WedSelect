import { prisma } from "./db";
import { hashPassword } from "./auth";

let seeded = false;

export async function ensureDefaultAccounts(): Promise<void> {
  if (seeded) return;
  try {
    const defaultPlans = [
      {
        id: "FREE_TRIAL",
        name: "Free Trial",
        maxPhotosPerProject: 500,
        maxStorageMb: 5120,
        description: "Up to 500 photographs per wedding project",
      },
      {
        id: "STARTER",
        name: "Starter",
        maxPhotosPerProject: 500,
        maxStorageMb: 10240,
        description: "500 photos per wedding project",
      },
      {
        id: "PRO",
        name: "Professional",
        maxPhotosPerProject: 2000,
        maxStorageMb: 51200,
        description: "Up to 2,000 photographs per wedding project",
      },
      {
        id: "STUDIO",
        name: "Studio Plan",
        maxPhotosPerProject: 5000,
        maxStorageMb: 153600,
        description: "Up to 5,000 photographs per wedding project",
      },
      {
        id: "UNLIMITED",
        name: "Enterprise / Unlimited",
        maxPhotosPerProject: null,
        maxStorageMb: null,
        description: "Unlimited photographs & custom storage",
      },
    ];

    for (const plan of defaultPlans) {
      await prisma.subscriptionPlan.upsert({
        where: { id: plan.id },
        update: {},
        create: plan,
      });
    }

    // Optional Super Admin bootstrap ONLY when explicitly configured via env
    const adminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.SUPER_ADMIN_PASSWORD;
    if (adminEmail && adminPassword) {
      const existing = await prisma.user.findUnique({
        where: { email: adminEmail },
      });
      if (!existing) {
        await prisma.user.create({
          data: {
            email: adminEmail,
            name: "Platform Super Admin",
            studioName: "WedSelect HQ",
            passwordHash: hashPassword(adminPassword),
            role: "SUPER_ADMIN",
            plan: "UNLIMITED",
            isActive: true,
          },
        });
      }
    }

    seeded = true;
  } catch (err) {
    console.error("Seed error:", err);
  }
}
