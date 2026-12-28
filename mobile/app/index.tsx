import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useSession } from "@/lib/session";
import { PublicHome } from "@/components/public-home";
import { entryRoute } from "@/lib/public-home";
export default function Index() {
  const destination = entryRoute(useSession());
  if (destination === "loading")
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#121315",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color="#ffffff" accessibilityLabel="Opening Haccora" />
      </View>
    );
  if (destination === "public") return <PublicHome />;
  return <Redirect href={destination} />;
}
