import { useCallback, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { ComplianceCard, CompliancePage, complianceStyles } from "@/components/compliance-list";
import { useSession } from "@/lib/session";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDate } from "@/lib/operational-day";
import { supabase } from "@/lib/supabase";
import { colours } from "@/lib/theme";
import {
  confirmSupplierDirectoryRow,
  matchesSupplier,
  supplierCertificateState,
  supplierReviewOrder,
  supplierReviewSummary,
  SUPPLIER_DIRECTORY_FIELDS,
  type SupplierFilter,
} from "@/lib/supplier-directory";

export default function Suppliers() {
  const { session, workspaceReady, organizationId, organizationName, role, serviceStatus } =
    useSession();
  if (
    !session ||
    !workspaceReady ||
    !organizationId ||
    serviceStatus !== "active" ||
    !["owner", "manager"].includes(role ?? "")
  ) {
    return (
      <CompliancePage
        eyebrow="SUPPLY CHAIN"
        title="Supplier review"
        intro="An active owner or manager workspace is required."
        loading={false}
        footer="No supplier evidence is available."
      />
    );
  }
  return (
    <SupplierView
      key={JSON.stringify([session.user.id, organizationId, role])}
      organizationId={organizationId}
      organizationName={organizationName}
    />
  );
}

function SupplierView({
  organizationId,
  organizationName,
}: {
  organizationId: string;
  organizationName: string | null;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SupplierFilter>("needs-review");
  const [page, setPage] = useState(0);
  const load = useCallback(
    async (current: () => boolean) => {
      const rows = await readEvidencePages<unknown>(
        (from, to) =>
          supabase
            .from("suppliers")
            .select(SUPPLIER_DIRECTORY_FIELDS, { count: "exact" })
            .eq("organization_id", organizationId)
            .order("name")
            .order("id")
            .range(from, to),
        (row) => confirmSupplierDirectoryRow(row, organizationId).id,
        current,
      );
      const now = new Date();
      return {
        rows: rows.map((row) => confirmSupplierDirectoryRow(row, organizationId)),
        today: operationalDate(now, "Europe/London"),
        horizon: operationalDate(now, "Europe/London", 30),
      };
    },
    [organizationId],
  );
  const evidence = useFocusedEvidence(load);
  const result = evidence.data;
  const matching = result
    ? supplierReviewOrder(result.rows, result.today, result.horizon).filter((row) =>
        matchesSupplier(row, query, filter, result.today, result.horizon),
      )
    : [];
  const pages = Math.max(1, Math.ceil(matching.length / 20));
  const current = Math.min(page, pages - 1);
  const summary = result ? supplierReviewSummary(result.rows, result.today, result.horizon) : null;
  const labels = { all: "All", pending: "Pending", "needs-review": "Certificate review" };
  return (
    <CompliancePage
      eyebrow="SUPPLY CHAIN"
      title="Supplier review"
      intro={organizationName ?? "Selected company"}
      loading={evidence.status === "loading"}
      footer="Recorded dates and statuses are not certification or verification. Document review and supplier updates are under More → Supplier updates."
    >
      {evidence.status === "error" ? (
        <ComplianceCard
          title="Supplier evidence unavailable"
          detail="No totals are being inferred."
        />
      ) : (
        result &&
        summary && (
          <>
            <ComplianceCard
              title={summary.visible + " visible suppliers"}
              detail={
                summary.pending +
                " pending · " +
                summary.certificateReview +
                " certificates need review · UK " +
                result.today
              }
            />
            <TextInput
              accessibilityLabel="Search suppliers"
              placeholder="Name, category or contact"
              value={query}
              onChangeText={(value) => {
                setQuery(value);
                setPage(0);
              }}
              style={{
                borderWidth: 1,
                borderColor: colours.muted,
                borderRadius: 10,
                padding: 12,
                minHeight: 48,
              }}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(["all", "pending", "needs-review"] as const).map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: filter === value }}
                  onPress={() => {
                    setFilter(value);
                    setPage(0);
                  }}
                  style={{
                    padding: 12,
                    minHeight: 48,
                    borderWidth: filter === value ? 2 : 1,
                    borderColor: colours.brand,
                    borderRadius: 10,
                  }}
                >
                  <Text>{labels[value]}</Text>
                </Pressable>
              ))}
            </View>
            <Text accessibilityLiveRegion="polite">
              {matching.length} matching · Page {current + 1} of {pages}
            </Text>
            {matching.length === 0 && <ComplianceCard title="No matching visible suppliers" />}
            {matching.slice(current * 20, (current + 1) * 20).map((row) => {
              const state = supplierCertificateState(
                row.cert_expires_on,
                result.today,
                result.horizon,
              );
              return (
                <ComplianceCard
                  key={row.id}
                  title={row.name}
                  detail={(row.category ?? "Uncategorised") + " · " + row.status}
                  status={
                    <Text
                      style={[
                        complianceStyles.badge,
                        state !== "later" && complianceStyles.warning,
                      ]}
                    >
                      {state === "later" ? "Recorded date" : "Review"}
                    </Text>
                  }
                >
                  <Text>
                    Expiry: {row.cert_expires_on ?? "Not recorded"} · {state}
                  </Text>
                  {row.contact && <Text>Contact: {row.contact}</Text>}
                  {row.email && <Text>{row.email}</Text>}
                  {row.phone && <Text>{row.phone}</Text>}
                </ComplianceCard>
              );
            })}
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Pressable
                accessibilityRole="button"
                disabled={current === 0}
                accessibilityState={{ disabled: current === 0 }}
                onPress={() => setPage(current - 1)}
                style={{ padding: 14, opacity: current === 0 ? 0.5 : 1 }}
              >
                <Text>Previous</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={current + 1 >= pages}
                accessibilityState={{ disabled: current + 1 >= pages }}
                onPress={() => setPage(current + 1)}
                style={{ padding: 14, opacity: current + 1 >= pages ? 0.5 : 1 }}
              >
                <Text>Next</Text>
              </Pressable>
            </View>
          </>
        )
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setPage(0);
          evidence.refresh();
        }}
        style={{ padding: 14, alignItems: "center" }}
      >
        <Text style={{ fontWeight: "700" }}>Refresh suppliers</Text>
      </Pressable>
    </CompliancePage>
  );
}
