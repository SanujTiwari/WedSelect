import { Tabs } from "expo-router";
import { FolderKanban, Settings } from "lucide-react-native";
import { useAppColors } from "../../src/lib/theme";

export default function PhotographerTabsLayout() {
  const colors = useAppColors();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.cardBorder,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "WedSelect Studio",
          tabBarLabel: "Projects",
          tabBarIcon: ({ color, size }) => (
            <FolderKanban size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Studio & Plan",
          tabBarLabel: "Studio",
          tabBarIcon: ({ color, size }) => (
            <Settings size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="project/[id]"
        options={{
          href: null,
          title: "Manage Project",
        }}
      />
    </Tabs>
  );
}
