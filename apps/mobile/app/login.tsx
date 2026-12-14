import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Camera } from "lucide-react-native";
import { apiFetch } from "../src/lib/api";
import { saveUserToken } from "../src/lib/storage";
import { registerForPushNotificationsAsync } from "../src/lib/notifications";
import { useAppColors } from "../src/lib/theme";

export default function PhotographerLoginScreen() {
  const router = useRouter();
  const colors = useAppColors();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [studioName, setStudioName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email: email.trim(), password }
          : {
              name: name.trim(),
              studioName: studioName.trim() || undefined,
              phone: phone.trim() || undefined,
              email: email.trim(),
              password,
            };

      const res = await apiFetch<{ token: string }>(
        endpoint,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
        "none"
      );

      if (!res.token) {
        setError("Server did not return a mobile token. Please redeploy your backend on Render.");
        return;
      }

      await saveUserToken(res.token);
      void registerForPushNotificationsAsync("user");
      router.replace("/(photographer)/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.container, { backgroundColor: colors.bg }]}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.cardBorder },
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: colors.accentDark }]}>
            <Camera size={22} color="#FFFFFF" />
          </View>
          <Text style={[styles.heading, { color: colors.text }]}>
            {mode === "login" ? "Studio Sign In" : "Create Studio Account"}
          </Text>

          <View style={styles.tabs}>
            <Pressable
              onPress={() => {
                setMode("login");
                setError(null);
              }}
              style={[
                styles.tab,
                mode === "login" && { backgroundColor: colors.accentDark },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: mode === "login" ? "#FFFFFF" : colors.muted },
                ]}
              >
                Sign In
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setMode("register");
                setError(null);
              }}
              style={[
                styles.tab,
                mode === "register" && { backgroundColor: colors.accentDark },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: mode === "register" ? "#FFFFFF" : colors.muted },
                ]}
              >
                Register
              </Text>
            </Pressable>
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {mode === "register" && (
            <>
              <Text style={[styles.label, { color: colors.muted }]}>
                Full Name
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Anmol Sharma"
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
              <Text style={[styles.label, { color: colors.muted }]}>
                Studio Name
              </Text>
              <TextInput
                value={studioName}
                onChangeText={setStudioName}
                placeholder="Anmol Videography"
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
              <Text style={[styles.label, { color: colors.muted }]}>Phone</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91 98765 43210"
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
            </>
          )}

          <Text style={[styles.label, { color: colors.muted }]}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="studio@example.com"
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
            placeholder="••••••••"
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
            onPress={() => void handleSubmit()}
            style={[styles.btn, { backgroundColor: colors.accentDark }]}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.btnText}>
                {mode === "login" ? "Sign In" : "Create Studio Account"}
              </Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 20 },
  card: { borderRadius: 24, borderWidth: 1, padding: 22 },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 12,
  },
  heading: { fontSize: 22, fontWeight: "800", textAlign: "center" },
  tabs: {
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.25)",
    borderRadius: 14,
    padding: 4,
    marginTop: 16,
    marginBottom: 16,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  tabText: { fontSize: 13, fontWeight: "700" },
  label: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 12,
  },
  btn: {
    marginTop: 6,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: "center",
  },
  btnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  errorBox: {
    backgroundColor: "rgba(239,68,68,0.12)",
    borderColor: "rgba(239,68,68,0.35)",
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { color: "#FCA5A5", fontSize: 13 },
});
