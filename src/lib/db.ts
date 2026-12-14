import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required for PostgreSQL");
  }
  const pool =
    globalForPrisma.pgPool ??
    new Pool({
      connectionString,
      max: 10,
    });
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.pgPool = pool;
  }
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function createDatabaseBackup(): Promise<{
  filename: string;
  size: number;
  createdAt: string;
}> {
  const backupDir = path.resolve(process.cwd(), "storage", "backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const [
    users,
    projects,
    events,
    photos,
    uploadBatches,
    activities,
    downloadJobs,
    notifications,
    subscriptionPlans,
    announcements,
  ] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        studioName: true,
        phone: true,
        role: true,
        plan: true,
        customPhotoLimit: true,
        customStorageLimitMb: true,
        isActive: true,
        createdAt: true,
      },
    }),
    prisma.weddingProject.findMany(),
    prisma.weddingEvent.findMany(),
    prisma.photo.findMany(),
    prisma.uploadBatch.findMany(),
    prisma.activityLog.findMany(),
    prisma.downloadJob.findMany(),
    prisma.notification.findMany(),
    prisma.subscriptionPlan.findMany(),
    prisma.platformAnnouncement.findMany(),
  ]);

  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      users,
      projects,
      events,
      photos,
      uploadBatches,
      activities,
      downloadJobs,
      notifications,
      subscriptionPlans,
      announcements,
    },
    null,
    2
  );

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `wedselect-pg-backup-${stamp}.json`;
  const destPath = path.join(backupDir, filename);
  fs.writeFileSync(destPath, payload, "utf8");
  const stat = fs.statSync(destPath);

  return {
    filename,
    size: stat.size,
    createdAt: new Date().toISOString(),
  };
}
