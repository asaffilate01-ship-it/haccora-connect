import { PanelProvider } from "@/components/panel";
import { Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionProvider, useSession } from "@/lib/session";
import { AppLockProvider } from "@/lib/app-lock";
import { Text, View } from "react-native";
import { BottomNav } from "@/components/bottom-nav";
import { colours } from "@/lib/theme";

function WorkspaceHeaderTitle({ title }: { title: string }) {
  const pathname = usePathname();
  const context = useSession();
  const publicRoute = [
    "/",
    "/login",
    "/practice",
    "/forgot-password",
    "/reset-password",
    "/onboarding",
    "/platform-access",
    "/account-status",
  ].includes(pathname);
  const showContext =
    !publicRoute &&
    !context.loading &&
    context.workspaceReady &&
    !context.platformRole &&
    context.serviceStatus === "active";
  const company = context.organizationName ?? "Company not available";
  const premises = context.locationName ?? "Premises not selected";
  return (
    <View style={{ flexShrink: 1, minWidth: 0 }}>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={{ color: colours.ink, fontSize: 15, fontWeight: "800" }}
      >
        {title}
      </Text>
      {showContext && (
        <Text
          accessibilityLabel={`Active workspace: ${company}, ${premises}`}
          numberOfLines={1}
          style={{ color: colours.muted, fontSize: 11 }}
        >
          {company} · {premises}
        </Text>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <AppLockProvider>
        <PanelProvider>
          <StatusBar style="dark" />
          <View style={{ flex: 1 }}>
            <Stack
              screenOptions={{
                contentStyle: { backgroundColor: colours.canvas },
                headerBackButtonDisplayMode: "minimal",
                headerShadowVisible: false,
                headerStyle: { backgroundColor: colours.canvas },
                headerTintColor: colours.ink,
                headerTitle: ({ children }) => <WorkspaceHeaderTitle title={children} />,
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="supplier" options={{ title: "Supplier workspace" }} />
              <Stack.Screen name="login" options={{ title: "Haccora" }} />
              <Stack.Screen name="forgot-password" options={{ title: "Reset password" }} />
              <Stack.Screen name="reset-password" options={{ title: "New password" }} />
              <Stack.Screen name="onboarding" options={{ title: "Set up workspace" }} />
              <Stack.Screen
                name="platform-access"
                options={{ title: "Haccora platform", headerBackVisible: false }}
              />
              <Stack.Screen
                name="account-status"
                options={{ title: "Account status", headerBackVisible: false }}
              />
              <Stack.Screen
                name="dashboard"
                options={{ title: "Today", headerBackVisible: false }}
              />
              <Stack.Screen name="sync" options={{ title: "Sync recovery" }} />
              <Stack.Screen name="temperature" options={{ title: "Temperature check" }} />
              <Stack.Screen name="checks" options={{ title: "Daily check" }} />
              <Stack.Screen name="diary" options={{ title: "Daily diary" }} />
              <Stack.Screen name="actions" options={{ title: "Corrective actions" }} />
              <Stack.Screen name="alerts" options={{ title: "Action inbox" }} />
              <Stack.Screen name="incidents" options={{ title: "Incidents" }} />
              <Stack.Screen name="documents" options={{ title: "Evidence library" }} />
              <Stack.Screen name="staff-compliance" options={{ title: "Staff compliance" }} />
              <Stack.Screen name="operations" options={{ title: "Site registers" }} />
              <Stack.Screen name="training" options={{ title: "Training & certificates" }} />
              <Stack.Screen name="inductions" options={{ title: "Staff induction" }} />
              <Stack.Screen name="fitness-to-work" options={{ title: "Fitness to work" }} />
              <Stack.Screen name="goods-in" options={{ title: "Delivery check" }} />
              <Stack.Screen name="kitchens" options={{ title: "Kitchen comparison" }} />
              <Stack.Screen name="first-week" options={{ title: "First seven shifts" }} />
              <Stack.Screen name="practice" options={{ title: "Practice shift" }} />
              <Stack.Screen name="orders" options={{ title: "Purchase orders" }} />
              <Stack.Screen name="purchasing" options={{ title: "Purchase draft" }} />
              <Stack.Screen name="stock" options={{ title: "Stock & replenishment" }} />
              <Stack.Screen name="suppliers" options={{ title: "Supplier review" }} />
              <Stack.Screen name="waste" options={{ title: "Waste records" }} />
              <Stack.Screen name="cleaning" options={{ title: "Cleaning schedule" }} />
              <Stack.Screen name="allergens" options={{ title: "Allergen lookup" }} />
              <Stack.Screen name="scan-asset" options={{ title: "Scan equipment" }} />
              <Stack.Screen name="assets/index" options={{ title: "Equipment" }} />
              <Stack.Screen name="assets/[assetId]" options={{ title: "Equipment record" }} />
              <Stack.Screen name="quick-log" options={{ title: "Quick log" }} />
              <Stack.Screen name="more" options={{ title: "All tools" }} />
              <Stack.Screen name="workspaces" options={{ title: "Switch workspace" }} />
              <Stack.Screen name="safe-methods" options={{ title: "Safe methods" }} />
              <Stack.Screen name="ppds" options={{ title: "PPDS labels" }} />
              <Stack.Screen name="inspection-readiness" options={{ title: "Evidence readiness" }} />
              <Stack.Screen name="coach" options={{ title: "Compliance coach" }} />
              <Stack.Screen name="settings" options={{ title: "Alerts & security" }} />
              <Stack.Screen name="business-network" options={{ title: "Business network" }} />
              <Stack.Screen name="billing" options={{ title: "Billing & subscription" }} />
            </Stack>
            <BottomNav />
          </View>
        </PanelProvider>
      </AppLockProvider>
    </SessionProvider>
  );
}
