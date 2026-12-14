import { useColorScheme } from "react-native";

export interface AppColors {
  bg: string;
  card: string;
  cardBorder: string;
  text: string;
  muted: string;
  accent: string;
  accentDark: string;
  inputBg: string;
  danger: string;
  success: string;
}

const DARK: AppColors = {
  bg: "#0A0A0C",
  card: "#141417",
  cardBorder: "rgba(255,255,255,0.1)",
  text: "#F5F5F7",
  muted: "#A1A1AA",
  accent: "#F97316",
  accentDark: "#EA580C",
  inputBg: "#0F0F12",
  danger: "#EF4444",
  success: "#10B981",
};

const LIGHT: AppColors = {
  bg: "#FAF9F6",
  card: "#FFFFFF",
  cardBorder: "#E7E5E4",
  text: "#1C1917",
  muted: "#57534E",
  accent: "#EA580C",
  accentDark: "#C2410C",
  inputBg: "#F5F5F4",
  danger: "#DC2626",
  success: "#059669",
};

export function useAppColors(): AppColors {
  const scheme = useColorScheme();
  return scheme === "light" ? LIGHT : DARK;
}
