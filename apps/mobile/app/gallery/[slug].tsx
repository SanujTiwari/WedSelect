import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getClientSlug, getClientToken } from "../../src/lib/storage";
import { useAppColors } from "../../src/lib/theme";

export default function DeepLinkGalleryEntry() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const colors = useAppColors();

  useEffect(() => {
    (async () => {
      const [token, savedSlug] = await Promise.all([
        getClientToken(),
        getClientSlug(),
      ]);
      if (token && savedSlug === slug) {
        router.replace("/(client)/gallery");
      } else {
        router.replace({
          pathname: "/client-login",
          params: { slug: slug || "" },
        });
      }
    })();
  }, [slug, router]);

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.bg,
      }}
    >
      <ActivityIndicator size="large" color={colors.accent} />
    </View>
  );
}
