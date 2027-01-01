import { usePanel } from "@/lib/use-panel";
import { useEffect, useState, useRef } from "react";
import {
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { router, useIsFocused } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import {
  ArrowRight,
  ChevronRight,
  CircleHelp,
  House,
  Layers,
  LogIn,
  Play,
  Tag,
} from "lucide-react-native";
import { BrandLogo } from "./BrandLogo";
import { colours } from "@/lib/theme";
import { templates, tools, invitationUrl, publicOrigin } from "@/lib/public-home";
import { COMMERCIAL_PLANS, formatPlanPrice } from "@/lib/commercial-plans";

const tabs = [
  ["Home", House],
  ["Features", Layers],
  ["Pricing", Tag],
  ["Help", CircleHelp],
  ["Sign in", LogIn],
] as const;
const previews = [
  ["Today", require("@/assets/mobile-today.jpg"), "Review the shift and see which checks are due."],
  [
    "Temperature",
    require("@/assets/mobile-temperature.jpg"),
    "Record a reading and follow up on an exception.",
  ],
  ["Diary", require("@/assets/mobile-diary.jpg"), "Leave the next team a clear handover."],
] as const;
function Action({
  title,
  go,
  secondary = false,
}: {
  title: string;
  go: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={go}
      style={({ pressed }) => [s.cta, secondary && s.secondary, pressed && s.pressed]}
    >
      <Text style={[s.ctaText, secondary && s.ink]}>{title}</Text>
      <ArrowRight size={18} color={secondary ? colours.ink : "white"} />
    </Pressable>
  );
}
function Row({ label, path, detail }: { label: string; path: string; detail?: string }) {
  const openPanel = usePanel();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens inside Haccora"
      style={({ pressed }) => [s.row, pressed && s.pressed]}
      onPress={() => openPanel(publicOrigin + path, label)}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.label}>{label}</Text>
        {detail && <Text style={s.body}>{detail}</Text>}
      </View>
      <ChevronRight size={18} color={colours.brand} />
    </Pressable>
  );
}
function Film() {
  const player = useVideoPlayer(require("@/assets/haccora-product-tour.mp4"), (p) => p.play());
  return (
    <View style={{ gap: 10 }}>
      <VideoView
        player={player}
        style={s.movie}
        nativeControls
        contentFit="contain"
        fullscreenOptions={{ enable: true }}
      />
      <Text style={{ color: "#ddd", lineHeight: 20 }}>
        Opening checks, HACCP records, staff tasks and inspector-ready evidence — all in one place.
        Food safety, organised. Haccora.
      </Text>
    </View>
  );
}
function Invite() {
  const openPanel = usePanel();
  const [input, change] = useState("");
  const [invalid, warn] = useState(false);
  return (
    <View style={s.card}>
      <Text style={s.sub}>Accept an invitation</Text>
      <Text style={s.body}>
        Paste the Haccora link from your email. Review and accept it here, then sign in.
      </Text>
      <TextInput
        accessibilityLabel="Invitation link"
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        value={input}
        onChangeText={(v) => {
          change(v);
          warn(false);
        }}
        placeholder="Invitation link"
        placeholderTextColor={colours.muted}
        style={s.input}
      />
      {invalid && (
        <Text accessibilityRole="alert" style={{ color: colours.brand }}>
          Use the full Haccora team or inspector invitation link.
        </Text>
      )}
      <Action
        title="Open invitation"
        secondary
        go={() => {
          const url = invitationUrl(input);
          if (!url) {
            warn(true);
            return;
          }
          change("");
          openPanel(url, "Invitation");
        }}
      />
    </View>
  );
}
export function PublicHome() {
  const openPanel = usePanel();
  const open = (path: string) => openPanel(publicOrigin + path, "Contact Haccora");
  const [tab, select] = useState(0);
  const [preview, show] = useState(0);
  const [watch, play] = useState(false);
  const [plan, choose] = useState(0);
  const [filter, search] = useState("");
  const [title, image, caption] = previews[preview];
  const selected = COMMERCIAL_PLANS[plan];
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const safe = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 760;
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) play(false);
  }, [focused]);
  function go(next: number) {
    play(false);
    if (next === 4) {
      router.push("/login");
      return;
    }
    select(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  useEffect(() => {
    if (!focused) return;
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      if (watch) {
        play(false);
        return true;
      }
      if (tab !== 0) {
        select(0);
        scroll.current?.scrollTo({ y: 0, animated: false });
        return true;
      }
      return false;
    });
    return () => h.remove();
  }, [focused, tab, watch]);
  const results = tools.filter(([a, b]) =>
    (a + " " + b).toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <View style={{ flex: 1, backgroundColor: "#121315", paddingTop: safe.top }}>
      {focused && <StatusBar style="light" />}
      <View style={[s.header, { paddingLeft: safe.left + 18, paddingRight: safe.right + 18 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Haccora home"
          style={{ flexShrink: 1, minHeight: 44, justifyContent: "center" }}
          onPress={() => go(0)}
        >
          <BrandLogo light maxWidth={122} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => go(4)} style={s.sign}>
          <Text style={{ color: "white", fontWeight: "700", fontSize: 15 }}>Sign in</Text>
          <ChevronRight color="white" size={17} />
        </Pressable>
      </View>
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: colours.canvas, marginLeft: safe.left, marginRight: safe.right }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        {tab === 0 && (
          <View style={{ backgroundColor: "#121315" }}>
            <View
              style={[
                s.section,
                { paddingVertical: 26 },
                wide && { flexDirection: "row", alignItems: "center" },
              ]}
            >
              <View style={{ gap: 12, flex: wide ? 1 : undefined }}>
                <Text style={[s.kicker, { color: "#ffbec7" }]}>FOOD SAFETY FOR UK KITCHENS</Text>
                <Text accessibilityRole="header" style={[s.h1, { color: "white" }]}>
                  Safer kitchens.{"\n"}Simpler food safety.
                </Text>
                {wide && (
                  <Text style={s.light}>
                    From opening checks to inspection evidence, see what needs attention at every
                    site.
                  </Text>
                )}
              </View>
              <View style={wide ? { flex: 1 } : undefined}>
                {watch ? (
                  <Film />
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Play Haccora in the kitchen, 10 seconds"
                    onPress={() => play(true)}
                    style={s.movie}
                  >
                    <Image
                      source={require("@/assets/haccora-product-tour-poster.jpg")}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                    />
                    <View style={s.caption}>
                      <View style={s.play}>
                        <Play color="white" fill="white" size={17} />
                      </View>
                      <Text style={{ color: "white", fontWeight: "700", fontSize: 15, flex: 1 }}>
                        See Haccora in the kitchen · 10s
                      </Text>
                    </View>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        )}
        <View style={s.section}>
          {tab === 0 && (
            <>
              <Text style={s.body}>
                Record daily checks, follow up on issues and find evidence for your next inspection.
              </Text>
              <Action title="Request two-month trial" go={() => open("/contact?interest=trial")} />
              <Action title="Compare plans from £9.99 + VAT" secondary go={() => go(2)} />
              <Text style={s.note}>
                Monthly pricing. Trial requests are reviewed before access is granted.
              </Text>
              <Text style={s.sub}>Explore Haccora</Text>
              <Pressable accessibilityRole="button" style={s.card} onPress={() => go(1)}>
                <Text style={s.label}>Inside a working shift →</Text>
                <Text style={s.body}>Browse checks, temperatures and the daily diary.</Text>
              </Pressable>
              <Invite />
            </>
          )}
          {tab === 1 && (
            <>
              <Text style={s.kicker}>PRODUCT TOUR</Text>
              <Text accessibilityRole="header" style={s.h1}>
                Inside a shift
              </Text>
              <View style={s.wrap}>
                {previews.map(([label], i) => (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: i === preview }}
                    style={[s.chip, i === preview && s.selected]}
                    onPress={() => show(i)}
                  >
                    <Text style={[s.tab, i === preview && s.white]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={s.card}>
                <Text style={s.label}>{caption}</Text>
                <Image
                  source={image}
                  accessibilityLabel={title + " product screenshot"}
                  resizeMode="contain"
                  style={{ width: "100%", height: 358 }}
                />
                <Text style={s.note}>Illustrative screen · no customer data</Text>
              </View>
              <TextInput
                value={filter}
                onChangeText={search}
                accessibilityLabel="Find a feature"
                style={s.input}
                placeholder="Find checks, allergens, suppliers…"
                placeholderTextColor={colours.muted}
              />
              <View style={s.card}>
                {results.map(([a, b, c]) => (
                  <Row key={a} label={a} detail={b} path={c} />
                ))}
                {!results.length && <Action secondary title="Clear search" go={() => search("")} />}
              </View>
              <Action title="Compare plans" go={() => go(2)} />
            </>
          )}
          {tab === 2 && (
            <>
              <Text style={s.kicker}>PLANS AND PRICING</Text>
              <Text style={s.h1} accessibilityRole="header">
                Choose your plan
              </Text>
              <View style={s.wrap}>
                {COMMERCIAL_PLANS.map((item, i) => (
                  <Pressable
                    key={item.code}
                    accessibilityRole="button"
                    accessibilityState={{ selected: i === plan }}
                    style={[s.chip, i === plan && s.selected]}
                    onPress={() => choose(i)}
                  >
                    <Text style={[s.tab, i === plan && s.white]}>{item.name}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={s.card} accessibilityLiveRegion="polite">
                <Text style={s.sub}>{selected.name}</Text>
                <Text style={s.h1}>{formatPlanPrice(selected.pricePence)}</Text>
                {selected.pricePence !== null && (
                  <Text style={s.note}>
                    {selected.checkout
                      ? "Per month + VAT"
                      : "Indicative monthly price + VAT · by agreement"}
                  </Text>
                )}
                <Text style={s.label}>
                  {selected.sites} · {selected.seats}
                </Text>
                <Text style={s.body}>{selected.blurb}</Text>
                {selected.features.map((x) => (
                  <Text key={x} style={s.body}>
                    ✓ {x}
                  </Text>
                ))}
                <Action
                  title={
                    selected.checkout ? "Request two-month trial" : "Discuss your requirements"
                  }
                  go={() =>
                    open(
                      (selected.checkout ? "/contact?interest=trial&plan=" : "/contact?plan=") +
                        selected.code,
                    )
                  }
                />
                <Row label="Full pricing and franchise calculator" path="/pricing" />
              </View>
            </>
          )}
          {tab === 3 && (
            <>
              <Text style={s.kicker}>HELP CENTRE</Text>
              <Text style={s.h1} accessibilityRole="header">
                How can we help?
              </Text>
              <View style={s.card}>
                <Row label="Search the Help Centre" path="/help" />
                <Row label="Contact support" path="/contact" />
                <Row label="Service status" path="/status" />
                <Pressable
                  accessibilityRole="button"
                  style={s.row}
                  onPress={() => router.push("/forgot-password")}
                >
                  <Text style={s.label}>Reset password</Text>
                  <ChevronRight size={18} color={colours.ink} />
                </Pressable>
              </View>
              <Invite />
              <Text style={s.sub}>Free kitchen templates</Text>
              <View style={s.card}>
                {templates.map(([label, path]) => (
                  <Row key={label} label={label} path={path} />
                ))}
              </View>
              <View style={s.card}>
                <Row label="Privacy" path="/legal/privacy" />
                <Row label="Terms" path="/legal/terms" />
                <Row label="Company details" path="/legal/company-details" />
              </View>
            </>
          )}
        </View>
      </ScrollView>
      <View
        accessibilityRole="tablist"
        style={{
          backgroundColor: "white",
          flexDirection: "row",
          paddingBottom: Math.max(6, safe.bottom),
          paddingLeft: safe.left,
          paddingRight: safe.right,
          borderTopWidth: 1,
          borderColor: colours.line,
        }}
      >
        {tabs.map(([name, Icon], i) => (
          <Pressable
            accessibilityRole="tab"
            key={name}
            accessibilityState={{ selected: tab === i }}
            onPress={() => go(i)}
            style={s.nav}
          >
            <Icon size={21} color={tab === i ? colours.brand : colours.muted} />
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: tab === i ? colours.brand : colours.ink,
                textAlign: "center",
              }}
            >
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderColor: "#353538",
  },
  sign: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  section: { width: "100%", maxWidth: 960, alignSelf: "center", padding: 20, gap: 16 },
  h1: { color: colours.ink, fontWeight: "900", fontSize: 34, lineHeight: 38, letterSpacing: -1.35 },
  sub: { fontSize: 22, fontWeight: "800", color: colours.ink, letterSpacing: -0.55 },
  kicker: { color: colours.brand, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 },
  label: { fontWeight: "700", color: colours.ink, fontSize: 16, lineHeight: 22 },
  body: { color: "#49494b", fontSize: 16, lineHeight: 23 },
  note: { color: colours.muted, fontSize: 14, lineHeight: 20 },
  light: { color: "#ddd", fontSize: 16, lineHeight: 24 },
  movie: {
    aspectRatio: 16 / 9,
    width: "100%",
    backgroundColor: "#232326",
    borderRadius: 20,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  caption: {
    backgroundColor: "rgba(12,12,13,0.84)",
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  play: {
    alignItems: "center",
    justifyContent: "center",
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colours.brand,
  },
  card: {
    borderWidth: 1,
    borderColor: colours.line,
    backgroundColor: "white",
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  cta: {
    minHeight: 52,
    padding: 14,
    flexDirection: "row",
    backgroundColor: colours.brand,
    alignItems: "center",
    gap: 10,
    justifyContent: "center",
    borderRadius: 14,
  },
  ctaText: { fontSize: 16, color: "white", textAlign: "center", fontWeight: "700", flexShrink: 1 },
  secondary: { backgroundColor: "white", borderWidth: 1, borderColor: "#d8d8dc" },
  ink: { color: colours.ink },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    minHeight: 48,
    gap: 12,
  },
  input: {
    borderRadius: 12,
    borderColor: "#b9b9b9",
    borderWidth: 1,
    padding: 14,
    backgroundColor: "white",
    fontSize: 16,
    color: colours.ink,
  },
  nav: { flex: 1, minHeight: 60, alignItems: "center", justifyContent: "center", gap: 4 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: "#e7e7e6",
  },
  selected: { backgroundColor: colours.ink },
  tab: { fontSize: 14, color: colours.ink, fontWeight: "700" },
  white: { color: "white" },
  pressed: { opacity: 0.7 },
});
