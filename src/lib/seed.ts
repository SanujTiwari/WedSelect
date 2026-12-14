import { prisma } from "./db";
import { hashPassword } from "./auth";

let seeded = false;

export async function ensureDefaultAccounts(): Promise<void> {
  if (seeded) return;
  try {
    const adminCount = await prisma.user.count({
      where: { role: "SUPER_ADMIN" },
    });
    if (adminCount === 0) {
      await prisma.user.create({
        data: {
          email: "admin@wedselect.app",
          name: "Platform Super Admin",
          studioName: "WedSelect HQ",
          passwordHash: hashPassword("Admin@WedSelect2026"),
          role: "SUPER_ADMIN",
          plan: "UNLIMITED",
          isActive: true,
        },
      });
    }

    const photographerCount = await prisma.user.count({
      where: { role: "PHOTOGRAPHER" },
    });
    if (photographerCount === 0) {
      await prisma.user.create({
        data: {
          email: "studio@wedselect.app",
          name: "Aarav Mehta",
          studioName: "Aurelia Wedding Films",
          passwordHash: hashPassword("Studio@WedSelect2026"),
          role: "PHOTOGRAPHER",
          plan: "FREE_TRIAL",
          isActive: true,
        },
      });
    }
    seeded = true;
  } catch (err) {
    console.error("Seed error:", err);
  }
}
