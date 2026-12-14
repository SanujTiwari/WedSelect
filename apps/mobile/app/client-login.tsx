import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Heart, Lock } from "lucide-react-native";
import { apiFetch } from "../src/lib/api";
import { saveClientSession } from "../src/lib/storage";
import { registerForPushNotificationsAsync } from "../src/lib/notifications";
import { useAppColors } from "../src/lib/theme";

export default function ClientLoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string }>();
  const colors = useAppColors();

  const [clientId, setClientId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    if (!clientId.trim() || !password) {
      setError("Please enter your Client ID and Password.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        gallerySlug: string;
        projectId: string;
      }>(
        "/api/client/login",
        {
          method: "POST",
          body: JSON.stringify({
            clientId: clientId.trim().toUpperCase(),
            password,
            gallerySlug: params.slug || undefined,
          }),
        },
        "none"
      );

      if (!res.token) {
        setError("Server did not return a mobile token. Please redeploy your backend on Render.");
        return;
      }

      await saveClientSession(res.token, res.gallerySlug);
      void registerForPushNotificationsAsync("client");
      router.replace("/(client)/gallery");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.container, { backgroundColor: colors.bg }]}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.cardBorder },
        ]}
      >
        <View style={styles.iconWrap}>
          <Heart size={26} color={colors.accent} />
        </View>
        <Text style={[styles.heading, { color: colors.text }]}>
          Private Wedding Gallery
        </Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          Enter the Client ID &amp; Password shared by your photographer
        </Text>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <Text style={[styles.label, { color: colors.muted }]}>Client ID</Text>
        <TextInput
          value={clientId}
          onChangeText={setClientId}
          autoCapitalize="characters"
          placeholder="e.g. PRIYA-RAHUL-2026"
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

        <Text style={[styles.label, { color: colors.muted }]}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Enter your password"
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
          disabled={loading}
          onPress={() => void handleLogin()}
          style={[styles.btn, { backgroundColor: colors.accentDark }]}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Lock size={16} color="#FFFFFF" />
              <Text style={styles.btnText}>Open My Gallery</Text>
            </>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 20 },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "rgba(249,115,22,0.14)",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14,
  },
  heading: { fontSize: 22, fontWeight: "800", textAlign: "center" },
  sub: { fontSize: 13, textAlign: "center", marginTop: 6, marginBottom: 20 },
  label: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 14,
  },
  btn: {
    marginTop: 6,
    borderRadius: 999,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  errorBox: {
    backgroundColor: "rgba(239,68,68,0.12)",
    borderColor: "rgba(239,68,68,0.35)",
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  errorText: { color: "#FCA5A5", fontSize: 13 },
});
