import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { LogOut, ShieldCheck } from "lucide-react-native";
import { apiFetch } from "../../src/lib/api";
import { clearUserToken } from "../../src/lib/storage";
import { useAppColors } from "../../src/lib/theme";

interface ProfileResponse {
  user: {
    name: string;
    studioName: string | null;
    email: string;
    planName: string;
    maxPhotosPerProject: number | null;
  };
}

export default function PhotographerSettingsScreen() {
  const router = useRouter();
  const colors = useAppColors();
  const [profile, setProfile] = useState<ProfileResponse["user"] | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          const res = await apiFetch<ProfileResponse>(
            "/api/auth/me",
            {},
            "user"
          );
          setProfile(res.user);
        } finally {
          setLoading(false);
        }
      })();
    }, [])
  );

  function handleLogout() {
    Alert.alert("Sign Out?", "Sign out of your WedSelect Studio account?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await clearUserToken();
          router.replace("/");
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.cardBorder },
        ]}
      >
        <Text style={[styles.name, { color: colors.text }]}>
          {profile?.studioName || profile?.name}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>
          {profile?.name} · {profile?.email}
        </Text>

        <View
          style={[
            styles.planBox,
            { backgroundColor: colors.inputBg, borderColor: colors.cardBorder },
          ]}
        >
          <ShieldCheck size={18} color={colors.accent} />
          <View>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: 14 }}>
              {profile?.planName}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {profile?.maxPhotosPerProject
                ? `Up to ${profile.maxPhotosPerProject} photos per project`
                : "Unlimited photos"}
            </Text>
          </View>
        </View>
      </View>

      <Pressable
        onPress={handleLogout}
        style={[
          styles.logoutBtn,
          { backgroundColor: colors.card, borderColor: colors.danger },
        ]}
      >
        <LogOut size={18} color={colors.danger} />
        <Text style={{ color: colors.danger, fontWeight: "700" }}>
          Sign Out
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1, padding: 16, gap: 16 },
  card: { borderRadius: 20, borderWidth: 1, padding: 20 },
  name: { fontSize: 20, fontWeight: "800" },
  planBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  logoutBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
