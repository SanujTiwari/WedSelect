import * as SecureStore from "expo-secure-store";

const USER_TOKEN_KEY = "ws_user_token";
const CLIENT_TOKEN_KEY = "ws_client_token";
const CLIENT_SLUG_KEY = "ws_client_slug";
const PENDING_SELECTIONS_KEY = "ws_pending_selections";

export async function saveUserToken(token: string): Promise<void> {
  if (!token || typeof token !== "string") {
    throw new Error("Missing authentication token from server.");
  }
  await SecureStore.setItemAsync(USER_TOKEN_KEY, token);
}

export async function getUserToken(): Promise<string | null> {
  return SecureStore.getItemAsync(USER_TOKEN_KEY);
}

export async function clearUserToken(): Promise<void> {
  await SecureStore.deleteItemAsync(USER_TOKEN_KEY);
}

export async function saveClientSession(
  token: string,
  gallerySlug: string
): Promise<void> {
  if (!token || typeof token !== "string") {
    throw new Error("Missing client authentication token from server.");
  }
  await Promise.all([
    SecureStore.setItemAsync(CLIENT_TOKEN_KEY, token),
    SecureStore.setItemAsync(CLIENT_SLUG_KEY, String(gallerySlug || "")),
  ]);
}

export async function getClientToken(): Promise<string | null> {
  return SecureStore.getItemAsync(CLIENT_TOKEN_KEY);
}

export async function getClientSlug(): Promise<string | null> {
  return SecureStore.getItemAsync(CLIENT_SLUG_KEY);
}

export async function clearClientSession(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(CLIENT_TOKEN_KEY),
    SecureStore.deleteItemAsync(CLIENT_SLUG_KEY),
  ]);
}

export interface PendingSelectionOp {
  photoId: string;
  isSelected: boolean;
  timestamp: number;
}

export async function getPendingSelections(): Promise<PendingSelectionOp[]> {
  const raw = await SecureStore.getItemAsync(PENDING_SELECTIONS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as PendingSelectionOp[];
  } catch {
    return [];
  }
}

export async function setPendingSelections(
  ops: PendingSelectionOp[]
): Promise<void> {
  if (ops.length === 0) {
    await SecureStore.deleteItemAsync(PENDING_SELECTIONS_KEY);
  } else {
    await SecureStore.setItemAsync(PENDING_SELECTIONS_KEY, JSON.stringify(ops));
  }
}
