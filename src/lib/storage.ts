import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  deleteFromCloudinary,
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
} from "./cloudinary";

export const STORAGE_ROOT = path.resolve(process.cwd(), "storage");
export const MAX_PHOTO_BYTES = 50 * 1024 * 1024; // 50 MB per original photo

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export function resolveStoragePath(relativePath: string): string {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
  const resolved = path.resolve(STORAGE_ROOT, normalized);
  if (!resolved.startsWith(STORAGE_ROOT + path.sep) && resolved !== STORAGE_ROOT) {
    throw new Error("Invalid storage path");
  }
  return resolved;
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export function detectImageMimeFromMagicBytes(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function validateUploadFile(
  buffer: Buffer,
  filename: string,
  declaredMime?: string
): { valid: true; detectedMime: string; ext: string } | { valid: false; error: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "Empty file" };
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    return { valid: false, error: "File exceeds 50 MB limit" };
  }

  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: "Unsupported file extension. Allowed: JPG, JPEG, PNG, WebP",
    };
  }

  if (declaredMime && !ALLOWED_MIME_TYPES.has(declaredMime.toLowerCase())) {
    return { valid: false, error: "Unsupported MIME type" };
  }

  const detectedMime = detectImageMimeFromMagicBytes(buffer);
  if (!detectedMime) {
    return {
      valid: false,
      error: "Invalid or corrupted image file signature",
    };
  }

  return { valid: true, detectedMime, ext };
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export async function processAndStorePhoto(params: {
  photographerId: string;
  projectId: string;
  buffer: Buffer;
  ext: string;
  filename?: string;
  mimeType?: string;
}): Promise<{
  width: number;
  height: number;
  originalPath: string;
  previewPath: string;
  thumbPath: string;
}> {
  if (isCloudinaryConfigured()) {
    const uploaded = await uploadBufferToCloudinary({
      buffer: params.buffer,
      filename: params.filename || `photo${params.ext}`,
      mimeType: params.mimeType || "image/jpeg",
      folder: `wedselect/${params.photographerId}/${params.projectId}`,
    });
    return {
      width: uploaded.width,
      height: uploaded.height,
      originalPath: uploaded.secureUrl,
      previewPath: uploaded.previewUrl,
      thumbPath: uploaded.thumbUrl,
    };
  }

  const fileId = crypto.randomUUID();

  const origRel = path.join(
    "originals",
    params.photographerId,
    params.projectId,
    `${fileId}${params.ext}`
  );
  const prevRel = path.join(
    "previews",
    params.photographerId,
    params.projectId,
    `${fileId}.webp`
  );
  const thumbRel = path.join(
    "thumbnails",
    params.photographerId,
    params.projectId,
    `${fileId}.webp`
  );

  const origAbs = resolveStoragePath(origRel);
  const prevAbs = resolveStoragePath(prevRel);
  const thumbAbs = resolveStoragePath(thumbRel);

  await Promise.all([
    ensureDir(path.dirname(origAbs)),
    ensureDir(path.dirname(prevAbs)),
    ensureDir(path.dirname(thumbAbs)),
  ]);

  // Verify image & extract oriented dimensions
  const image = sharp(params.buffer, { failOn: "error" }).rotate();
  const metadata = await image.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;

  // Save original unchanged
  await fs.writeFile(origAbs, params.buffer);

  // Generate thumbnail (480px wide, fast loading for 1000+ grid) & preview (1600px max)
  await Promise.all([
    sharp(params.buffer)
      .rotate()
      .resize({ width: 480, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toFile(thumbAbs),
    sharp(params.buffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 })
      .toFile(prevAbs),
  ]);

  return {
    width,
    height,
    originalPath: origRel.replace(/\\/g, "/"),
    previewPath: prevRel.replace(/\\/g, "/"),
    thumbPath: thumbRel.replace(/\\/g, "/"),
  };
}

export async function safeDeleteFile(relativePath: string | null | undefined): Promise<void> {
  if (!relativePath) return;
  if (relativePath.startsWith("http://") || relativePath.startsWith("https://")) {
    await deleteFromCloudinary(relativePath);
    return;
  }
  try {
    const abs = resolveStoragePath(relativePath);
    await fs.unlink(abs);
  } catch {
    // Ignore missing files during cleanup
  }
}
