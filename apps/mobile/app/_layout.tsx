import { useEffect, useState } from "react";
import { StyleSheet, Text, useColorScheme, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import NetInfo from "@react-native-community/netinfo";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WifiOff } from "lucide-react-native";
import { useAppColors } from "../src/lib/theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 15_000,
    },
  },
});

export default function RootLayout() {
  const colors = useAppColors();
  const scheme = useColorScheme();
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return () => unsub();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        <StatusBar style={scheme === "light" ? "dark" : "light"} />
        {isOffline && (
          <View style={styles.offlineBanner}>
            <WifiOff size={14} color="#FFFFFF" />
            <Text style={styles.offlineText}>
              You are offline. Changes will sync when reconnected.
            </Text>
          </View>
        )}
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen
            name="client-login"
            options={{ title: "Open My Gallery" }}
          />
          <Stack.Screen
            name="login"
            options={{ title: "Photographer Login" }}
          />
          <Stack.Screen name="(client)" options={{ headerShown: false }} />
          <Stack.Screen
            name="(photographer)"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="gallery/[slug]"
            options={{ title: "Opening Gallery..." }}
          />
        </Stack>
      </View>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  offlineBanner: {
    backgroundColor: "#B91C1C",
    paddingTop: 44,
    paddingBottom: 8,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  offlineText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
});
