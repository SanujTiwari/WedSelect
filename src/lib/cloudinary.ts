import crypto from "node:crypto";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const url = process.env.CLOUDINARY_URL;
  if (url && url.startsWith("cloudinary://")) {
    try {
      const parsed = new URL(url);
      const cloudName = parsed.hostname;
      const apiKey = decodeURIComponent(parsed.username);
      const apiSecret = decodeURIComponent(parsed.password);
      if (cloudName && apiKey && apiSecret) {
        return { cloudName, apiKey, apiSecret };
      }
    } catch {
      // fall through to individual env vars
    }
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  return null;
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryConfig() !== null;
}

export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto
    .createHash("sha1")
    .update(`${toSign}${apiSecret}`)
    .digest("hex");
}

export function buildCloudinaryVariants(secureUrl: string): {
  originalUrl: string;
  previewUrl: string;
  thumbUrl: string;
} {
  // Insert Cloudinary transformation flags right after /image/upload/
  const marker = "/image/upload/";
  const idx = secureUrl.indexOf(marker);
  if (idx === -1) {
    return {
      originalUrl: secureUrl,
      previewUrl: secureUrl,
      thumbUrl: secureUrl,
    };
  }
  const prefix = secureUrl.slice(0, idx + marker.length);
  const rest = secureUrl.slice(idx + marker.length);
  return {
    originalUrl: secureUrl,
    previewUrl: `${prefix}w_1600,c_limit,q_auto,f_auto/${rest}`,
    thumbUrl: `${prefix}w_480,c_limit,q_auto,f_auto/${rest}`,
  };
}

export async function uploadBufferToCloudinary(params: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  folder: string;
}): Promise<{
  publicId: string;
  secureUrl: string;
  previewUrl: string;
  thumbUrl: string;
  width: number;
  height: number;
}> {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error("Cloudinary is not configured");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams(
    { folder: params.folder, timestamp },
    cfg.apiSecret
  );

  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: params.mimeType,
  });
  form.append("file", blob, params.filename);
  form.append("api_key", cfg.apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", params.folder);
  form.append("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`,
    { method: "POST", body: form }
  );

  const json = (await res.json()) as {
    public_id?: string;
    secure_url?: string;
    width?: number;
    height?: number;
    error?: { message?: string };
  };

  if (!res.ok || !json.secure_url || !json.public_id) {
    throw new Error(json.error?.message || "Cloudinary upload failed");
  }

  const variants = buildCloudinaryVariants(json.secure_url);
  return {
    publicId: json.public_id,
    secureUrl: variants.originalUrl,
    previewUrl: variants.previewUrl,
    thumbUrl: variants.thumbUrl,
    width: json.width ?? 0,
    height: json.height ?? 0,
  };
}

export async function deleteFromCloudinary(urlOrPublicId: string): Promise<void> {
  const cfg = getCloudinaryConfig();
  if (!cfg || !urlOrPublicId.startsWith("http")) return;

  try {
    // Extract public_id from https://res.cloudinary.com/<cloud>/image/upload/v1234/folder/name.jpg
    const marker = "/image/upload/";
    const idx = urlOrPublicId.indexOf(marker);
    if (idx === -1) return;
    let rest = urlOrPublicId.slice(idx + marker.length);
    rest = rest.replace(/^v\d+\//, "");
    const publicId = rest.replace(/\.[^/.]+$/, "");
    if (!publicId) return;

    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams(
      { public_id: publicId, timestamp },
      cfg.apiSecret
    );

    const form = new FormData();
    form.append("public_id", publicId);
    form.append("api_key", cfg.apiKey);
    form.append("timestamp", String(timestamp));
    form.append("signature", signature);

    await fetch(
      `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`,
      { method: "POST", body: form }
    ).catch(() => {});
  } catch {
    // Ignore cleanup errors
  }
}
