import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowRight, Plus, Share2, X } from "lucide-react-native";
import { API_BASE_URL, apiFetch } from "../../src/lib/api";
import { useAppColors } from "../../src/lib/theme";

interface ProjectItem {
  id: string;
  brideName: string;
  groomName: string;
  weddingDate: string;
  eventName: string;
  clientId: string;
  gallerySlug: string;
  status: string;
  totalPhotos: number;
  selectedPhotos: number;
  selectionPercent: number;
}

interface DashboardResponse {
  projects: ProjectItem[];
  summary: {
    totalProjects: number;
    totalPhotos: number;
    totalSelected: number;
    pendingSelections: number;
  };
  plan: { name: string; maxPhotosPerProject: number | null };
}

export default function PhotographerDashboardScreen() {
  const router = useRouter();
  const colors = useAppColors();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [brideName, setBrideName] = useState("");
  const [groomName, setGroomName] = useState("");
  const [weddingDate, setWeddingDate] = useState("");
  const [eventName, setEventName] = useState("Wedding & Reception");

  const [newCreds, setNewCreds] = useState<{
    clientId: string;
    clientPassword: string;
    gallerySlug: string;
    brideName: string;
    groomName: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<DashboardResponse>(
        "/api/projects",
        {},
        "user"
      );
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("Unauthorized")) {
        router.replace("/login");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function handleCreateProject() {
    if (!brideName.trim() || !groomName.trim() || !weddingDate.trim()) {
      Alert.alert("Missing Info", "Please fill Bride, Groom, and Wedding Date.");
      return;
    }
    setCreating(true);
    try {
      const res = await apiFetch<{
        project: { brideName: string; groomName: string };
        credentials: {
          clientId: string;
          clientPassword: string;
          gallerySlug: string;
        };
      }>(
        "/api/projects",
        {
          method: "POST",
          body: JSON.stringify({
            brideName: brideName.trim(),
            groomName: groomName.trim(),
            weddingDate: weddingDate.trim(),
            eventName: eventName.trim() || "Wedding",
            status: "ACTIVE",
          }),
        },
        "user"
      );
      setShowCreate(false);
      setBrideName("");
      setGroomName("");
      setWeddingDate("");
      setNewCreds({
        ...res.credentials,
        brideName: res.project.brideName,
        groomName: res.project.groomName,
      });
      await load();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not create project"
      );
    } finally {
      setCreating(false);
    }
  }

  async function shareCredentials(creds: NonNullable<typeof newCreds>) {
    const link = `${API_BASE_URL}/gallery/${creds.gallerySlug}`;
    await Share.share({
      message: `Hi ${creds.brideName} & ${creds.groomName}! Your private wedding gallery is ready on WedSelect.\n\nLink: ${link}\nClient ID: ${creds.clientId}\nPassword: ${creds.clientPassword}`,
    });
  }

  if (loading && !data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <FlatList
        data={data?.projects ?? []}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 90 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <View style={{ marginBottom: 16 }}>
            <View style={styles.kpiGrid}>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: colors.card, borderColor: colors.cardBorder },
                ]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>
                  Projects
                </Text>
                <Text style={[styles.kpiValue, { color: colors.text }]}>
                  {data?.summary.totalProjects ?? 0}
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: colors.card, borderColor: colors.cardBorder },
                ]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>
                  Uploaded
                </Text>
                <Text style={[styles.kpiValue, { color: colors.text }]}>
                  {data?.summary.totalPhotos ?? 0}
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: colors.card, borderColor: colors.cardBorder },
                ]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>
                  Selected
                </Text>
                <Text style={[styles.kpiValue, { color: colors.accent }]}>
                  {data?.summary.totalSelected ?? 0}
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: colors.card, borderColor: colors.cardBorder },
                ]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>
                  Pending
                </Text>
                <Text style={[styles.kpiValue, { color: colors.text }]}>
                  {data?.summary.pendingSelections ?? 0}
                </Text>
              </View>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Wedding Projects
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {data?.plan.name}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No wedding projects yet
            </Text>
            <Text style={[styles.emptySub, { color: colors.muted }]}>
              Tap + below to create your first wedding project.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/(photographer)/project/[id]",
                params: { id: item.id },
              })
            }
            style={[
              styles.projectCard,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
            <View style={styles.projectTop}>
              <View>
                <Text style={[styles.projectTitle, { color: colors.text }]}>
                  {item.brideName} &amp; {item.groomName}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                  {item.eventName} · {item.weddingDate}
                </Text>
              </View>
              <ArrowRight size={18} color={colors.accent} />
            </View>

            <View style={styles.projectStats}>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {item.totalPhotos} uploaded ·{" "}
                <Text style={{ color: colors.accent, fontWeight: "700" }}>
                  {item.selectedPhotos} selected ({item.selectionPercent}%)
                </Text>
              </Text>
            </View>
          </Pressable>
        )}
      />

      {/* Floating Create Button */}
      <Pressable
        onPress={() => setShowCreate(true)}
        style={[styles.fab, { backgroundColor: colors.accentDark }]}
      >
        <Plus size={24} color="#FFFFFF" />
      </Pressable>

      {/* Create Project Modal */}
      <Modal
        visible={showCreate}
        animationType="slide"
        transparent
        onRequestClose={() => setShowCreate(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                New Wedding Project
              </Text>
              <Pressable onPress={() => setShowCreate(false)}>
                <X size={20} color={colors.muted} />
              </Pressable>
            </View>

            <TextInput
              value={brideName}
              onChangeText={setBrideName}
              placeholder="Bride Name (e.g. Priya)"
              placeholderTextColor="#71717A"
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.cardBorder,
                  color: colors.text,
                },
              ]}
            />
            <TextInput
              value={groomName}
              onChangeText={setGroomName}
              placeholder="Groom Name (e.g. Rahul)"
              placeholderTextColor="#71717A"
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.cardBorder,
                  color: colors.text,
                },
              ]}
            />
            <TextInput
              value={weddingDate}
              onChangeText={setWeddingDate}
              placeholder="Wedding Date (e.g. 12/12/2026)"
              placeholderTextColor="#71717A"
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.cardBorder,
                  color: colors.text,
                },
              ]}
            />
            <TextInput
              value={eventName}
              onChangeText={setEventName}
              placeholder="Event Name"
              placeholderTextColor="#71717A"
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.cardBorder,
                  color: colors.text,
                },
              ]}
            />

            <Pressable
              disabled={creating}
              onPress={() => void handleCreateProject()}
              style={[styles.createBtn, { backgroundColor: colors.accentDark }]}
            >
              {creating ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                  Create &amp; Generate Client Login
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Share Generated Credentials Modal */}
      <Modal
        visible={newCreds !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setNewCreds(null)}
      >
        {newCreds && (
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Gallery Ready for {newCreds.brideName} &amp;{" "}
                {newCreds.groomName}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>
                Client ID: {newCreds.clientId}
                {"\n"}Password: {newCreds.clientPassword}
              </Text>

              <Pressable
                onPress={() => void shareCredentials(newCreds)}
                style={[
                  styles.createBtn,
                  {
                    backgroundColor: colors.accentDark,
                    flexDirection: "row",
                    gap: 8,
                  },
                ]}
              >
                <Share2 size={16} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                  Share via WhatsApp / SMS
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setNewCreds(null)}
                style={{ alignItems: "center", paddingVertical: 10 }}
              >
                <Text style={{ color: colors.muted, fontWeight: "600" }}>
                  Close
                </Text>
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
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  kpiCard: {
    width: "48%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  kpiLabel: { fontSize: 12 },
  kpiValue: { fontSize: 24, fontWeight: "800", marginTop: 4 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
  },
  sectionTitle: { fontSize: 18, fontWeight: "800" },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "700" },
  emptySub: { fontSize: 13, marginTop: 4, textAlign: "center" },
  projectCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  projectTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  projectTitle: { fontSize: 17, fontWeight: "700" },
  projectStats: { marginTop: 10 },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: { borderRadius: 24, borderWidth: 1, padding: 20 },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: "800" },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  createBtn: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
});
