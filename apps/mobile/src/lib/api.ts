import {
  clearClientSession,
  clearUserToken,
  getClientToken,
  getUserToken,
} from "./storage";

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://wedselect.onrender.com"
).replace(/\/+$/, "");

export type AuthScope = "user" | "client" | "none";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  scope: AuthScope = "none"
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (scope === "user") {
    const token = await getUserToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  } else if (scope === "client") {
    const token = await getClientToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    if (scope === "user") await clearUserToken();
    if (scope === "client") await clearClientSession();
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    throw new ApiError(
      (data.error as string) || `Request failed (${res.status})`,
      res.status,
      data.code as string | undefined
    );
  }

  return data as T;
}

export function getMediaUrl(
  photoId: string,
  variant: "thumb" | "preview" | "original" = "thumb"
): string {
  return `${API_BASE_URL}/api/media/${photoId}?variant=${variant}`;
}
