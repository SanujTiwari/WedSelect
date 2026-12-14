import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { CheckCircle2, Heart, Trash2 } from "lucide-react-native";
import { apiFetch, getMediaUrl } from "../../src/lib/api";
import { getClientToken } from "../../src/lib/storage";
import { useAppColors } from "../../src/lib/theme";

interface CartItem {
  id: string;
  photoNumber: number;
  originalFilename: string;
}

interface CartResponse {
  project: {
    brideName: string;
    groomName: string;
    maxSelections: number | null;
    minSelections: number | null;
    allowUnselect: boolean;
    isLocked: boolean;
    submittedCount: number | null;
  };
  counts: { selectedCount: number; totalPhotos: number };
  cartItems: CartItem[];
}

export default function ClientCartScreen() {
  const colors = useAppColors();
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<CartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const tok = await getClientToken();
      setToken(tok);
      const res = await apiFetch<CartResponse>(
        "/api/gallery?tab=selected&limit=12",
        {},
        "client"
      );
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadCart();
    }, [loadCart])
  );

  async function removeItem(photoId: string) {
    try {
      await apiFetch(
        "/api/gallery/select",
        {
          method: "POST",
          body: JSON.stringify({ photoId, isSelected: false }),
        },
        "client"
      );
      await loadCart();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not remove photo"
      );
    }
  }

  function confirmClearAll() {
    Alert.alert(
      "Clear All Favourites?",
      "This will unselect all photos in your list.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear All",
          style: "destructive",
          onPress: async () => {
            await apiFetch("/api/gallery/select", { method: "DELETE" }, "client");
            await loadCart();
          },
        },
      ]
    );
  }

  function confirmSubmit() {
    Alert.alert(
      "Send Final Selection?",
      `Send ${data?.counts.selectedCount ?? 0} selected photos to your photographer?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Send Now",
          onPress: async () => {
            setSubmitting(true);
            try {
              await apiFetch("/api/gallery/submit", { method: "POST" }, "client");
              Alert.alert(
                "Sent!",
                "Your photo selection has been sent to your photographer."
              );
              await loadCart();
            } catch (err) {
              Alert.alert(
                "Notice",
                err instanceof Error ? err.message : "Submission failed"
              );
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  }

  if (loading && !data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const items = data?.cartItems ?? [];
  const project = data?.project;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: colors.card, borderColor: colors.cardBorder },
        ]}
      >
        <Text style={[styles.summaryTitle, { color: colors.text }]}>
          {data?.counts.selectedCount ?? 0} Favourites Selected
        </Text>
        <Text style={[styles.summarySub, { color: colors.muted }]}>
          Out of {data?.counts.totalPhotos ?? 0} total photos
          {project?.maxSelections
            ? ` · ${Math.max(
                0,
                project.maxSelections - (data?.counts.selectedCount ?? 0)
              )} remaining`
            : ""}
        </Text>
      </View>

      {items.length === 0 ? (
        <View style={styles.center}>
          <Heart size={40} color={colors.muted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            No favourites yet
          </Text>
          <Text style={[styles.emptySub, { color: colors.muted }]}>
            Tap Select on any photo in the Photos tab.
          </Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 110 }}
          renderItem={({ item }) => (
            <View
              style={[
                styles.rowCard,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <Image
                source={{
                  uri: getMediaUrl(item.id, "thumb"),
                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                }}
                style={styles.rowThumb}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowNum, { color: colors.accent }]}>
                  #{String(item.photoNumber).padStart(3, "0")}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.rowName, { color: colors.text }]}
                >
                  {item.originalFilename}
                </Text>
              </View>
              {!project?.isLocked && project?.allowUnselect && (
                <Pressable
                  onPress={() => void removeItem(item.id)}
                  style={styles.removeBtn}
                >
                  <Trash2 size={18} color={colors.danger} />
                </Pressable>
              )}
            </View>
          )}
        />
      )}

      {items.length > 0 && (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.card, borderTopColor: colors.cardBorder },
          ]}
        >
          {project?.isLocked ? (
            <View style={styles.lockedBanner}>
              <CheckCircle2 size={18} color={colors.success} />
              <Text style={{ color: colors.success, fontWeight: "700" }}>
                Selection Sent ({data?.counts.selectedCount} photos)
              </Text>
            </View>
          ) : (
            <View style={styles.footerRow}>
              {project?.allowUnselect && (
                <Pressable
                  onPress={confirmClearAll}
                  style={[styles.clearBtn, { borderColor: colors.danger }]}
                >
                  <Text style={{ color: colors.danger, fontWeight: "700" }}>
                    Clear All
                  </Text>
                </Pressable>
              )}
              <Pressable
                disabled={submitting}
                onPress={confirmSubmit}
                style={[
                  styles.submitBtn,
                  { backgroundColor: colors.accentDark, flex: 1 },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>
                    Send My Selection ({data?.counts.selectedCount})
                  </Text>
                )}
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  container: { flex: 1 },
  summaryCard: {
    margin: 14,
    marginBottom: 4,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  summaryTitle: { fontSize: 18, fontWeight: "800" },
  summarySub: { fontSize: 12, marginTop: 4 },
  emptyTitle: { fontSize: 17, fontWeight: "700", marginTop: 12 },
  emptySub: { fontSize: 13, marginTop: 4 },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  rowThumb: { width: 58, height: 58, borderRadius: 12, backgroundColor: "#18181B" },
  rowNum: { fontSize: 12, fontWeight: "800" },
  rowName: { fontSize: 13, marginTop: 2 },
  removeBtn: { padding: 10 },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    borderTopWidth: 1,
  },
  footerRow: { flexDirection: "row", gap: 10 },
  clearBtn: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 14,
    justifyContent: "center",
  },
  submitBtn: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  lockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 8,
  },
});
