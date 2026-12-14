import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { apiFetch } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForPushNotificationsAsync(
  scope: "user" | "client"
): Promise<string | null> {
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "WedSelect Alerts",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync();
    const expoToken = tokenData.data;

    await apiFetch(
      "/api/mobile/push-token",
      {
        method: "POST",
        body: JSON.stringify({
          expoToken,
          platform: Platform.OS === "ios" ? "ios" : "android",
          enabled: true,
        }),
      },
      scope
    );

    return expoToken;
  } catch {
    // Push notifications must never block core workflows
    return null;
  }
}
