import { PrismaClient } from "@/generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import fs from "node:fs";
import path from "node:path";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const envUrl = process.env.WEDSELECT_DATABASE_URL || process.env.DATABASE_URL;
  const dbUrl =
    envUrl && envUrl.startsWith("file:")
      ? envUrl
      : "file:./storage/wedselect.db";
  const adapter = new PrismaLibSql({
    url: dbUrl,
  });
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
  const dbPath = path.resolve(process.cwd(), "storage", "wedselect.db");
  const backupDir = path.resolve(process.cwd(), "storage", "backups");
  fs.mkdirSync(backupDir, { recursive: true });

  // Flush WAL before copying so backup is consistent
  try {
    await prisma.$executeRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
  } catch {
    // Ignore if WAL is not active
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `wedselect-backup-${stamp}.db`;
  const destPath = path.join(backupDir, filename);
  fs.copyFileSync(dbPath, destPath);
  const stat = fs.statSync(destPath);

  return {
    filename,
    size: stat.size,
    createdAt: new Date().toISOString(),
  };
}
