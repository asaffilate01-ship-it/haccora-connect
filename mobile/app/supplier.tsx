import { ScrollView, Text, Pressable } from "react-native";
import { Redirect } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { VendorOrders } from "@/components/vendor-orders";
import { screen } from "@/lib/theme";
export default function Supplier() {
  const { session, loading } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  return (
    <ScrollView contentContainerStyle={[screen, { gap: 18 }]} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: 27, fontWeight: "800" }}>Supplier orders</Text>
      <Text>
        Latest 100 assigned orders. Send delivery updates to the purchasing team. Only the kitchen
        can confirm receipt.
      </Text>
      <VendorOrders actor={session.user.id} key={session.user.id} />
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 48 }}
        onPress={() => void supabase.auth.signOut({ scope: "local" })}
      >
        <Text>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}
