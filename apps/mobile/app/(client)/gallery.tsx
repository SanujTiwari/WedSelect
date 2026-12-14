import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import NetInfo from "@react-native-community/netinfo";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  LogOut,
  Search,
  X,
} from "lucide-react-native";
import { apiFetch, getMediaUrl } from "../../src/lib/api";
import {
  clearClientSession,
  getClientToken,
  getPendingSelections,
  setPendingSelections,
} from "../../src/lib/storage";
import { useAppColors } from "../../src/lib/theme";

interface GalleryPhoto {
  id: string;
  photoNumber: number;
  originalFilename: string;
  isSelected: boolean;
}

interface EventItem {
  id: string;
  name: string;
  _count: { photos: number };
}

interface GalleryData {
  project: {
    brideName: string;
    groomName: string;
    weddingDate: string;
    eventName: string;
    studioName: string;
    maxSelections: number | null;
    allowUnselect: boolean;
    isLocked: boolean;
    deadlinePassed: boolean;
  };
  counts: {
    totalPhotos: number;
    selectedCount: number;
    remainingCount: number;
  };
  events: EventItem[];
  pagination: { page: number; hasMore: boolean };
  photos: GalleryPhoto[];
}

const COL_WIDTH = (Dimensions.get("window").width - 36) / 2;

export default function ClientGalleryScreen() {
  const router = useRouter();
  const colors = useAppColors();

  const [token, setToken] = useState<string | null>(null);
  const [project, setProject] = useState<GalleryData["project"] | null>(null);
  const [counts, setCounts] = useState({
    totalPhotos: 0,
    selectedCount: 0,
    remainingCount: 0,
  });
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [search, setSearch] = useState("");
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [viewerIdx, setViewerIdx] = useState<number | null>(null);

  const loadGallery = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else if (!refreshing) setLoading(true);

      try {
        const tok = await getClientToken();
        if (!tok) {
          router.replace("/client-login");
          return;
        }
        setToken(tok);

        const qs = new URLSearchParams({
          tab: "all",
          search,
          eventId: selectedEventId,
          page: String(targetPage),
          limit: "40",
        });

        const data = await apiFetch<GalleryData>(
          `/api/gallery?${qs.toString()}`,
          {},
          "client"
        );
        setProject(data.project);
        setCounts(data.counts);
        setEvents(data.events || []);
        setHasMore(data.pagination.hasMore);
        setPage(targetPage);
        setPhotos((prev) =>
          append ? [...prev, ...data.photos] : data.photos
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to load";
        if (msg.includes("Unauthorized")) {
          router.replace("/client-login");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [search, selectedEventId, refreshing, router]
  );

  useEffect(() => {
    void loadGallery(1, false);
  }, [loadGallery]);

  // Flush pending offline selections when network returns
  useEffect(() => {
    const unsub = NetInfo.addEventListener(async (state) => {
      if (state.isConnected) {
        const pending = await getPendingSelections();
        if (pending.length === 0) return;
        const remaining = [];
        for (const op of pending) {
          try {
            await apiFetch(
              "/api/gallery/select",
              {
                method: "POST",
                body: JSON.stringify({
                  photoId: op.photoId,
                  isSelected: op.isSelected,
                }),
              },
              "client"
            );
          } catch {
            remaining.push(op);
          }
        }
        await setPendingSelections(remaining);
        void loadGallery(1, false);
      }
    });
    return () => unsub();
  }, [loadGallery]);

  async function toggleSelect(photo: GalleryPhoto) {
    if (project?.isLocked || project?.deadlinePassed) {
      Alert.alert("Locked", "Photo selection is currently locked.");
      return;
    }

    const next = !photo.isSelected;
    // Optimistic update
    setPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, isSelected: next } : p))
    );
    setCounts((c) => ({
      ...c,
      selectedCount: Math.max(0, c.selectedCount + (next ? 1 : -1)),
    }));

    try {
      const res = await apiFetch<{
        selectedCount: number;
        totalPhotos: number;
      }>(
        "/api/gallery/select",
        {
          method: "POST",
          body: JSON.stringify({ photoId: photo.id, isSelected: next }),
        },
        "client"
      );
      setCounts({
        totalPhotos: res.totalPhotos,
        selectedCount: res.selectedCount,
        remainingCount: Math.max(0, res.totalPhotos - res.selectedCount),
      });
    } catch (err) {
      const net = await NetInfo.fetch();
      if (!net.isConnected) {
        const pending = await getPendingSelections();
        pending.push({
          photoId: photo.id,
          isSelected: next,
          timestamp: Date.now(),
        });
        await setPendingSelections(pending);
      } else {
        // Rollback on server validation error (e.g. max limit)
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === photo.id ? { ...p, isSelected: !next } : p
          )
        );
        setCounts((c) => ({
          ...c,
          selectedCount: Math.max(0, c.selectedCount + (next ? -1 : 1)),
        }));
        Alert.alert(
          "Selection Notice",
          err instanceof Error ? err.message : "Could not save selection"
        );
      }
    }
  }

  async function handleLogout() {
    await clearClientSession();
    router.replace("/");
  }

  if (loading && photos.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const activePhoto = viewerIdx !== null ? photos[viewerIdx] ?? null : null;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Top Info & Search */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: colors.card, borderBottomColor: colors.cardBorder },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.coupleTitle, { color: colors.text }]}>
              {project?.brideName} &amp; {project?.groomName}
            </Text>
            <Text style={[styles.subText, { color: colors.muted }]}>
              Selected: {counts.selectedCount} / {counts.totalPhotos}
              {project?.maxSelections ? ` (Max ${project.maxSelections})` : ""}
            </Text>
          </View>
          <Pressable onPress={() => void handleLogout()} style={styles.logoutBtn}>
            <LogOut size={18} color={colors.muted} />
          </Pressable>
        </View>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.inputBg, borderColor: colors.cardBorder },
          ]}
        >
          <Search size={15} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search #number or filename..."
            placeholderTextColor="#71717A"
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>

        {events.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.eventRow}
          >
            <Pressable
              onPress={() => setSelectedEventId("")}
              style={[
                styles.pill,
                {
                  backgroundColor:
                    selectedEventId === "" ? colors.accentDark : colors.inputBg,
                },
              ]}
            >
              <Text
                style={{
                  color: selectedEventId === "" ? "#FFFFFF" : colors.muted,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                All Events
              </Text>
            </Pressable>
            {events.map((ev) => (
              <Pressable
                key={ev.id}
                onPress={() => setSelectedEventId(ev.id)}
                style={[
                  styles.pill,
                  {
                    backgroundColor:
                      selectedEventId === ev.id
                        ? colors.accentDark
                        : colors.inputBg,
                  },
                ]}
              >
                <Text
                  style={{
                    color:
                      selectedEventId === ev.id ? "#FFFFFF" : colors.muted,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  {ev.name} ({ev._count.photos})
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Photo Grid */}
      <FlatList
        data={photos}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.gridRow}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadGallery(1, false);
            }}
            tintColor={colors.accent}
          />
        }
        onEndReached={() => {
          if (hasMore && !loadingMore) {
            void loadGallery(page + 1, true);
          }
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator
              style={{ marginVertical: 16 }}
              color={colors.accent}
            />
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <View
            style={[
              styles.photoCard,
              {
                backgroundColor: colors.card,
                borderColor: item.isSelected
                  ? colors.accent
                  : colors.cardBorder,
              },
            ]}
          >
            <Pressable onPress={() => setViewerIdx(index)}>
              <Image
                source={{
                  uri: getMediaUrl(item.id, "thumb"),
                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                }}
                style={styles.thumb}
                resizeMode="cover"
              />
              <View style={styles.numBadge}>
                <Text style={styles.numText}>
                  #{String(item.photoNumber).padStart(3, "0")}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => void toggleSelect(item)}
              style={[
                styles.selectBtn,
                {
                  backgroundColor: item.isSelected
                    ? colors.accentDark
                    : colors.inputBg,
                },
              ]}
            >
              {item.isSelected ? (
                <>
                  <Check size={14} color="#FFFFFF" />
                  <Text style={styles.selectTextSelected}>Selected</Text>
                </>
              ) : (
                <>
                  <Heart size={14} color={colors.text} />
                  <Text style={[styles.selectText, { color: colors.text }]}>
                    Select
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        )}
      />

      {/* Full-Screen Zoomable Photo Viewer */}
      <Modal
        visible={activePhoto !== null}
        animationType="fade"
        transparent={false}
        onRequestClose={() => setViewerIdx(null)}
      >
        {activePhoto && viewerIdx !== null && (
          <View style={styles.viewerRoot}>
            <View style={styles.viewerTop}>
              <Text style={styles.viewerTitle}>
                #{String(activePhoto.photoNumber).padStart(3, "0")} ·{" "}
                {activePhoto.originalFilename}
              </Text>
              <Pressable
                onPress={() => setViewerIdx(null)}
                style={styles.viewerClose}
              >
                <X size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.viewerScroll}
              maximumZoomScale={3}
              minimumZoomScale={1}
              centerContent
            >
              <Image
                source={{
                  uri: getMediaUrl(activePhoto.id, "preview"),
                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                }}
                style={styles.viewerImg}
                resizeMode="contain"
              />
            </ScrollView>

            <View style={styles.viewerBottom}>
              <Pressable
                disabled={viewerIdx <= 0}
                onPress={() => setViewerIdx(viewerIdx - 1)}
                style={[styles.navCircle, viewerIdx <= 0 && { opacity: 0.3 }]}
              >
                <ChevronLeft size={22} color="#FFFFFF" />
              </Pressable>

              <Pressable
                onPress={() => void toggleSelect(activePhoto)}
                style={[
                  styles.viewerSelectBtn,
                  {
                    backgroundColor: activePhoto.isSelected
                      ? colors.accentDark
                      : "#FFFFFF",
                  },
                ]}
              >
                {activePhoto.isSelected ? (
                  <>
                    <Check size={18} color="#FFFFFF" />
                    <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                      Selected
                    </Text>
                  </>
                ) : (
                  <>
                    <Heart size={18} color="#0A0A0C" />
                    <Text style={{ color: "#0A0A0C", fontWeight: "700" }}>
                      Select Photo
                    </Text>
                  </>
                )}
              </Pressable>

              <Pressable
                disabled={viewerIdx >= photos.length - 1}
                onPress={() => setViewerIdx(viewerIdx + 1)}
                style={[
                  styles.navCircle,
                  viewerIdx >= photos.length - 1 && { opacity: 0.3 },
                ]}
              >
                <ChevronRight size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1 },
  topBar: { padding: 12, borderBottomWidth: 1, gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "center" },
  coupleTitle: { fontSize: 18, fontWeight: "800" },
  subText: { fontSize: 12, marginTop: 2 },
  logoutBtn: { padding: 8 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 13 },
  eventRow: { gap: 8, paddingVertical: 2 },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  grid: { padding: 12, paddingBottom: 30 },
  gridRow: { justifyContent: "space-between", marginBottom: 12 },
  photoCard: {
    width: COL_WIDTH,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  thumb: { width: "100%", height: COL_WIDTH * 1.15, backgroundColor: "#18181B" },
  numBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  numText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  selectBtn: {
    margin: 8,
    paddingVertical: 9,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  selectText: { fontSize: 12, fontWeight: "700" },
  selectTextSelected: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  viewerRoot: { flex: 1, backgroundColor: "#000000" },
  viewerTop: {
    paddingTop: 48,
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  viewerTitle: { color: "#E4E4E7", fontSize: 13, fontWeight: "600", flex: 1 },
  viewerClose: {
    padding: 8,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 10,
  },
  viewerScroll: { flex: 1, justifyContent: "center", alignItems: "center" },
  viewerImg: {
    width: Dimensions.get("window").width,
    height: Dimensions.get("window").height * 0.7,
  },
  viewerBottom: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    paddingBottom: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  viewerSelectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 26,
    paddingVertical: 13,
    borderRadius: 999,
  },
});
