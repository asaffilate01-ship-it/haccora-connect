import { inspectorDestination } from "@/lib/inspector-access";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Crypto from "expo-crypto";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

type Asset = {
  id: string;
  asset_code: string;
  qr_token: string;
  name: string;
  category: string | null;
  location: string | null;
  serial: string | null;
  status: string;
  next_service_at: string | null;
  retired_at: string | null;
};

export default function Assets() {
  const {
    inspectorScopes,
    platformRole,
    session,
    loading,
    organizationId,
    locationId,
    role,
    actionPermissions,
    serviceStatus,
  } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (platformRole) return <Redirect href="/platform-access" />;
  if (role === "inspector" && !inspectorDestination("/assets", inspectorScopes, locationId))
    return <Redirect href="/inspection-readiness" />;
  if (!organizationId || !locationId) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  return (
    <SiteAssets
      key={`${session.user.id}:${organizationId}:${locationId}:${role}`}
      organizationId={organizationId}
      locationId={locationId}
      userId={session.user.id}
      canManage={role !== "inspector" && actionPermissions.includes("assets.manage")}
    />
  );
}

const categories = [
  "fridge",
  "freezer",
  "chiller",
  "cold_room",
  "dry_storage",
  "shelf",
  "oven",
  "dishwasher",
  "extractor",
  "mixer",
  "probe",
  "prep_station",
  "sink",
  "other",
];

function SiteAssets({
  organizationId,
  locationId,
  userId,
  canManage,
}: {
  organizationId: string;
  locationId: string;
  userId: string;
  canManage: boolean;
}) {
  const [rows, setRows] = useState<Asset[]>([]);
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [category, setCategory] = useState("fridge");
  const [code, setCode] = useState(() => "EQ-" + Crypto.randomUUID().slice(0, 12).toUpperCase());
  const request = useRef(0);
  const writeLock = useRef(false);
  const load = useCallback(async () => {
    const current = ++request.current;
    setRefreshing(true);
    setError("");
    setRows([]);
    try {
      const {
        data,
        error: readError,
        count,
      } = await supabase
        .from("assets")
        .select(
          "id,asset_code,qr_token,name,category,location,serial,status,next_service_at,retired_at",
          { count: "exact" },
        )
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .order("name")
        .order("id");
      if (readError || !Array.isArray(data) || data.length !== count) {
        throw new Error("Equipment list unavailable or exceeds review limit");
      }
      if (current === request.current) setRows(data as Asset[]);
    } catch {
      if (current === request.current)
        setError("Equipment evidence is unavailable. Refresh to retry.");
    } finally {
      if (current === request.current) setRefreshing(false);
    }
  }, [organizationId, locationId]);
  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const addAsset = async () => {
    if (!canManage || saving || refreshing || error || writeLock.current) return;
    if (
      name.trim().length < 2 ||
      name.trim().length > 160 ||
      !/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(code)
    ) {
      setError("Enter an equipment name and valid unique asset code.");
      return;
    }
    writeLock.current = true;
    setSaving(true);
    const current = request.current;
    try {
      const live = await supabase.rpc("get_my_context");
      const ctx = live.data as Record<string, unknown> | null;
      if (
        live.error ||
        ctx?.organization_id !== organizationId ||
        ctx?.location_id !== locationId ||
        ctx?.service_status !== "active"
      )
        throw new Error("Workspace changed");
      const result = await supabase
        .from("assets")
        .insert({
          organization_id: organizationId,
          location_id: locationId,
          created_by: userId,
          asset_code: code,
          name: name.trim(),
          category,
          location: area.trim() || null,
          status: "ok",
        })
        .select("id,qr_token,asset_code,organization_id,location_id")
        .single();
      if (
        result.error ||
        result.data?.asset_code !== code ||
        result.data.organization_id !== organizationId ||
        result.data.location_id !== locationId ||
        typeof result.data.qr_token !== "string"
      )
        throw new Error("Asset not confirmed");
      if (current !== request.current) return;
      setAdding(false);
      setName("");
      setArea("");
      setCode("EQ-" + Crypto.randomUUID().slice(0, 12).toUpperCase());
      router.push({ pathname: "/assets/[assetId]", params: { assetId: result.data.qr_token } });
      await load();
    } catch {
      if (current === request.current) {
        await load();
        setError(
          "Asset creation was not confirmed. Check the existing list and code before retrying.",
        );
      }
    } finally {
      writeLock.current = false;
      setSaving(false);
    }
  };
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle
      ? rows.filter((row) =>
          [row.name, row.asset_code, row.serial, row.location]
            .filter(Boolean)
            .some((value) => value!.toLowerCase().includes(needle)),
        )
      : rows;
  }, [query, rows]);
  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} />}
    >
      <Text style={styles.eyebrow}>EQUIPMENT CONTROL</Text>
      <View style={styles.heading}>
        <View style={styles.flex}>
          <Text style={styles.title}>Scan. Check. Record.</Text>
          <Text style={styles.intro}>
            Open any item to see its details and complete timestamped history.
          </Text>
        </View>
        <Pressable style={styles.scan} onPress={() => router.push("/scan-asset")}>
          <Text style={styles.scanText}>Scan QR</Text>
        </Pressable>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.attention}>
          {error}
        </Text>
      ) : null}
      {canManage && (
        <Pressable
          style={styles.scan}
          disabled={saving || refreshing}
          onPress={() => setAdding(!adding)}
        >
          <Text style={styles.scanText}>{adding ? "Close asset form" : "+ Add asset"}</Text>
        </Pressable>
      )}
      {adding && canManage && (
        <View style={styles.cardForm}>
          <Text style={styles.name}>New equipment or storage area</Text>
          <Text style={styles.meta}>
            This asset belongs to the active premises. Its QR is generated by the server.
          </Text>
          <TextInput
            style={styles.search}
            accessibilityLabel="Asset name"
            placeholder="Fridge A, freezer B, prep bench"
            value={name}
            onChangeText={setName}
            maxLength={160}
          />
          <TextInput
            style={styles.search}
            accessibilityLabel="Asset code"
            value={code}
            onChangeText={(value) => setCode(value.toUpperCase())}
            maxLength={32}
            autoCapitalize="characters"
          />
          <TextInput
            style={styles.search}
            accessibilityLabel="Area"
            placeholder="Main kitchen, storage room"
            value={area}
            onChangeText={setArea}
            maxLength={160}
          />
          <View style={styles.categories}>
            {categories.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: category === item }}
                onPress={() => setCategory(item)}
                style={[styles.category, category === item && styles.categorySelected]}
              >
                <Text style={styles.code}>{item.replaceAll("_", " ")}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={styles.scan}
            disabled={saving || refreshing || !!error}
            onPress={() => void addAsset()}
          >
            <Text style={styles.scanText}>{saving ? "Saving…" : "Save and open asset"}</Text>
          </Pressable>
        </View>
      )}
      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder="Search name, code, serial or area"
      />
      {filtered.map((asset) => (
        <Pressable
          key={asset.id}
          style={styles.card}
          onPress={() =>
            router.push({ pathname: "/assets/[assetId]", params: { assetId: asset.qr_token } })
          }
        >
          <View style={styles.flex}>
            <Text style={styles.name}>{asset.name}</Text>
            <Text style={styles.code}>
              {asset.asset_code} · {asset.location || asset.category || "Equipment"}
            </Text>
            <Text style={styles.meta}>
              {asset.serial ? `Serial ${asset.serial}` : "Serial not recorded"}
              {asset.next_service_at
                ? ` · Due ${new Date(asset.next_service_at).toLocaleDateString("en-GB")}`
                : ""}
            </Text>
          </View>
          <Text style={[styles.status, asset.status === "attention" && styles.attention]}>
            {asset.retired_at ? "RETIRED" : asset.status.toUpperCase()} ›
          </Text>
        </Pressable>
      ))}
      {!refreshing && !error && filtered.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No equipment found</Text>
          <Text style={styles.emptyText}>
            Add equipment here if authorised. Find labels under More → Equipment labels.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 11, padding: 18, paddingBottom: 90 },
  cardForm: {
    backgroundColor: "#fff",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#ddd",
    padding: 14,
    gap: 10,
  },
  categories: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  category: { padding: 10, minHeight: 44, borderRadius: 9, borderColor: "#ccc", borderWidth: 1 },
  categorySelected: { borderColor: "#c8102e", backgroundColor: "#fce8eb" },
  eyebrow: { color: "#c8102e", fontSize: 12, fontWeight: "900", letterSpacing: 1.5 },
  heading: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  flex: { flex: 1 },
  title: { fontSize: 25, fontWeight: "800" },
  intro: { color: "#666", fontSize: 14, lineHeight: 20, marginTop: 3 },
  scan: {
    alignItems: "center",
    backgroundColor: "#c8102e",
    borderRadius: 9,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  scanText: { color: "#fff", fontSize: 14, fontWeight: "900" },
  search: {
    backgroundColor: "#fff",
    borderColor: "#ddd",
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 14,
    minHeight: 48,
    padding: 12,
  },
  card: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: "#e1e1e1",
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    minHeight: 76,
    padding: 14,
  },
  name: { fontSize: 16, fontWeight: "800" },
  code: {
    color: "#555",
    fontSize: 11,
    fontWeight: "800",
    marginTop: 3,
    textTransform: "uppercase",
  },
  meta: { color: "#777", fontSize: 12, marginTop: 5 },
  status: { color: "#176b3a", fontSize: 11, fontWeight: "900" },
  attention: { color: "#b42318" },
  empty: {
    alignItems: "center",
    borderColor: "#ccc",
    borderRadius: 13,
    borderStyle: "dashed",
    borderWidth: 1,
    padding: 24,
  },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptyText: { color: "#777", fontSize: 13, lineHeight: 19, marginTop: 5, textAlign: "center" },
});
