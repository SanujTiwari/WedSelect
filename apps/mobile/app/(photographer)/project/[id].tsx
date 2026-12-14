import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  CheckCircle2,
  Heart,
  ImagePlus,
  RefreshCw,
  Share2,
  XCircle,
} from "lucide-react-native";
import { API_BASE_URL, apiFetch, getMediaUrl } from "../../../src/lib/api";
import { getUserToken } from "../../../src/lib/storage";
import { useAppColors } from "../../../src/lib/theme";

interface PhotoRow {
  id: string;
  photoNumber: number;
  originalFilename: string;
  isSelected: boolean;
}

interface ProjectDetail {
  project: {
    id: string;
    brideName: string;
    groomName: string;
    clientId: string;
    gallerySlug: string;
    status: string;
    isLocked: boolean;
  };
  stats: {
    totalPhotos: number;
    selectedPhotos: number;
    remainingPhotos: number;
    maxPhotosPerProject: number | null;
  };
  photos: PhotoRow[];
}

interface UploadItem {
  uri: string;
  fileName: string;
  mimeType: string;
  status: "queued" | "uploading" | "done" | "duplicate" | "failed";
}

const COL_W = (Dimensions.get("window").width - 42) / 3;

export default function PhotographerProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useAppColors();
  const cancelRef = useRef(false);

  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<ProjectDetail | null>(null);
  const [filter, setFilter] = useState<"all" | "selected">("all");
  const [loading, setLoading] = useState(true);

  const [queue, setQueue] = useState<UploadItem[]>([]);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const tok = await getUserToken();
      setToken(tok);
      const res = await apiFetch<ProjectDetail>(
        `/api/projects/${id}?filter=${filter}&limit=90`,
        {},
        "user"
      );
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [id, filter]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function pickAndUploadPhotos() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Permission Needed",
        "Please allow photo library access to upload wedding photos."
      );
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      quality: 1,
    });

    if (picked.canceled || picked.assets.length === 0) return;

    const items: UploadItem[] = picked.assets.map((a, idx) => ({
      uri: a.uri,
      fileName: a.fileName || `photo_${Date.now()}_${idx}.jpg`,
      mimeType: a.mimeType || "image/jpeg",
      status: "queued",
    }));

    setQueue(items);
    void runUploadQueue(items);
  }

  async function runUploadQueue(items: UploadItem[]) {
    if (!id) return;
    cancelRef.current = false;
    setUploading(true);

    for (let i = 0; i < items.length; i++) {
      if (cancelRef.current) break;
      const item = items[i];
      if (!item || item.status === "done" || item.status === "duplicate") {
        continue;
      }

      setQueue((prev) =>
        prev.map((q, idx) => (idx === i ? { ...q, status: "uploading" } : q))
      );

      try {
        const fd = new FormData();
        fd.append("file", {
          uri: item.uri,
          name: item.fileName,
          type: item.mimeType,
        } as unknown as Blob);

        const res = await apiFetch<{ status: string }>(
          `/api/projects/${id}/photos`,
          { method: "POST", body: fd },
          "user"
        );

        setQueue((prev) =>
          prev.map((q, idx) =>
            idx === i
              ? {
                  ...q,
                  status: res.status === "duplicate" ? "duplicate" : "done",
                }
              : q
          )
        );
      } catch (err) {
        setQueue((prev) =>
          prev.map((q, idx) => (idx === i ? { ...q, status: "failed" } : q))
        );
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("limit reached")) {
          Alert.alert("Upload Limit Reached", msg);
          break;
        }
      }
    }

    setUploading(false);
    void load();
  }

  async function shareGallery() {
    if (!data) return;
    const link = `${API_BASE_URL}/gallery/${data.project.gallerySlug}`;
    await Share.share({
      message: `Hi ${data.project.brideName} & ${data.project.groomName}! Open your wedding gallery on WedSelect:\n${link}\nClient ID: ${data.project.clientId}`,
    });
  }

  async function reopenSelection() {
    if (!id) return;
    await apiFetch(
      `/api/projects/${id}`,
      { method: "PATCH", body: JSON.stringify({ reopenSelection: true }) },
      "user"
    );
    await load();
  }

  if (loading && !data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const doneCount = queue.filter(
    (q) => q.status === "done" || q.status === "duplicate"
  ).length;
  const failedItems = queue.filter((q) => q.status === "failed");

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.headerCard,
          { backgroundColor: colors.card, borderBottomColor: colors.cardBorder },
        ]}
      >
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>
              {data?.project.brideName} &amp; {data?.project.groomName}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
              {data?.stats.totalPhotos ?? 0} uploaded ·{" "}
              {data?.stats.selectedPhotos ?? 0} selected
            </Text>
          </View>

          <Pressable
            onPress={() => void shareGallery()}
            style={[styles.iconBtn, { borderColor: colors.cardBorder }]}
          >
            <Share2 size={18} color={colors.accent} />
          </Pressable>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            disabled={uploading}
            onPress={() => void pickAndUploadPhotos()}
            style={[
              styles.uploadBtn,
              { backgroundColor: colors.accentDark, flex: 1 },
            ]}
          >
            <ImagePlus size={16} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13 }}>
              {uploading ? "Uploading..." : "Upload Photos"}
            </Text>
          </Pressable>

          {data?.project.isLocked && (
            <Pressable
              onPress={() => void reopenSelection()}
              style={[styles.reopenBtn, { borderColor: colors.success }]}
            >
              <Text style={{ color: colors.success, fontSize: 12, fontWeight: "700" }}>
                Reopen
              </Text>
            </Pressable>
          )}
        </View>

        {queue.length > 0 && (
          <View
            style={[
              styles.queueBox,
              { backgroundColor: colors.inputBg, borderColor: colors.cardBorder },
            ]}
          >
            <View style={styles.queueRow}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>
                Upload Progress: {doneCount} / {queue.length}
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                {uploading && (
                  <Pressable
                    onPress={() => {
                      cancelRef.current = true;
                    }}
                  >
                    <XCircle size={18} color={colors.danger} />
                  </Pressable>
                )}
                {!uploading && failedItems.length > 0 && (
                  <Pressable onPress={() => void runUploadQueue(queue)}>
                    <RefreshCw size={18} color={colors.accent} />
                  </Pressable>
                )}
                {!uploading && doneCount === queue.length && (
                  <CheckCircle2 size={18} color={colors.success} />
                )}
              </View>
            </View>
          </View>
        )}

        <View style={styles.filterRow}>
          <Pressable
            onPress={() => setFilter("all")}
            style={[
              styles.filterTab,
              {
                backgroundColor:
                  filter === "all" ? colors.accentDark : colors.inputBg,
              },
            ]}
          >
            <Text
              style={{
                color: filter === "all" ? "#FFFFFF" : colors.muted,
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              All ({data?.stats.totalPhotos ?? 0})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter("selected")}
            style={[
              styles.filterTab,
              {
                backgroundColor:
                  filter === "selected" ? colors.accentDark : colors.inputBg,
              },
            ]}
          >
            <Text
              style={{
                color: filter === "selected" ? "#FFFFFF" : colors.muted,
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              Selected ({data?.stats.selectedPhotos ?? 0})
            </Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={data?.photos ?? []}
        keyExtractor={(p) => p.id}
        numColumns={3}
        contentContainerStyle={{ padding: 12 }}
        columnWrapperStyle={{ gap: 8, marginBottom: 8 }}
        renderItem={({ item }) => (
          <View style={styles.thumbWrap}>
            <Image
              source={{
                uri: getMediaUrl(item.id, "thumb"),
                headers: token ? { Authorization: `Bearer ${token}` } : {},
              }}
              style={styles.thumb}
            />
            {item.isSelected && (
              <View style={styles.selBadge}>
                <Heart size={12} color="#FFFFFF" fill="#FFFFFF" />
              </View>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1 },
  headerCard: { padding: 14, borderBottomWidth: 1, gap: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 18, fontWeight: "800" },
  iconBtn: { padding: 10, borderRadius: 12, borderWidth: 1 },
  actionRow: { flexDirection: "row", gap: 10 },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 999,
  },
  reopenBtn: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  queueBox: { padding: 10, borderRadius: 12, borderWidth: 1 },
  queueRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  filterRow: { flexDirection: "row", gap: 8 },
  filterTab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  thumbWrap: { width: COL_W, height: COL_W, borderRadius: 10, overflow: "hidden" },
  thumb: { width: "100%", height: "100%", backgroundColor: "#18181B" },
  selBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    backgroundColor: "#EA580C",
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
});
