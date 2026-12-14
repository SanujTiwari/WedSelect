import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowRight, Camera, Heart } from "lucide-react-native";
import { getClientToken, getUserToken } from "../src/lib/storage";
import { useAppColors } from "../src/lib/theme";

export default function WelcomeScreen() {
  const router = useRouter();
  const colors = useAppColors();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [clientTok, userTok] = await Promise.all([
          getClientToken(),
          getUserToken(),
        ]);
        if (clientTok) {
          router.replace("/(client)/gallery");
          return;
        }
        if (userTok) {
          router.replace("/(photographer)/dashboard");
          return;
        }
      } finally {
        setChecking(false);
      }
    })();
  }, [router]);

  if (checking) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.brandRow}>
        <View style={[styles.logoBox, { backgroundColor: colors.accentDark }]}>
          <Camera size={22} color="#FFFFFF" />
        </View>
        <Text style={[styles.brandText, { color: colors.text }]}>
          WedSelect
        </Text>
      </View>

      <View style={styles.hero}>
        <Text style={[styles.title, { color: colors.text }]}>
          View &amp; Select Your Wedding Photos
        </Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          All your wedding memories in one place. View your photos, choose your
          favourites, and share your selection with your photographer.
        </Text>

        <Pressable
          style={[styles.primaryBtn, { backgroundColor: colors.accentDark }]}
          onPress={() => router.push("/client-login")}
        >
          <Heart size={18} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Open My Gallery</Text>
          <ArrowRight size={18} color="#FFFFFF" />
        </Pressable>

        <Pressable
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorder,
            },
          ]}
          onPress={() => router.push("/login")}
        >
          <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
            Photographer Login
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { flex: 1, paddingHorizontal: 24, justifyContent: "space-between" },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 16,
  },
  logoBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: { fontSize: 20, fontWeight: "700" },
  hero: { flex: 1, justifyContent: "center", paddingBottom: 60 },
  title: {
    fontSize: 32,
    fontWeight: "800",
    textAlign: "center",
    lineHeight: 38,
  },
  subtitle: {
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    marginTop: 14,
    marginBottom: 32,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 999,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondaryBtn: {
    marginTop: 14,
    paddingVertical: 15,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
  },
  secondaryBtnText: { fontSize: 15, fontWeight: "600" },
});
