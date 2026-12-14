import { Tabs } from "expo-router";
import { Grid, Heart } from "lucide-react-native";
import { useAppColors } from "../../src/lib/theme";

export default function ClientTabsLayout() {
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
        name="gallery"
        options={{
          title: "Wedding Photos",
          tabBarLabel: "Photos",
          tabBarIcon: ({ color, size }) => <Grid size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: "My Favourites",
          tabBarLabel: "Favourites",
          tabBarIcon: ({ color, size }) => <Heart size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
