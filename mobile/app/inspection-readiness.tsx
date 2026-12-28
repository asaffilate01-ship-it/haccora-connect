import { evidenceScopes } from "@/lib/inspector-access";
import { useCallback } from "react";
import { Pressable, Text } from "react-native";
import { ComplianceCard, CompliancePage, complianceStyles } from "@/components/compliance-list";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";

type Evidence = { label: string; count: number; attention?: boolean };

export default function InspectionReadiness() {
  const {
    session,
    inspectorScopes,
    platformRole,
    workspaceReady,
    organizationId,
    locationId,
    locationName,
    role,
    serviceStatus,
  } = useSession();
  if (
    !session ||
    platformRole ||
    !role ||
    !workspaceReady ||
    !organizationId ||
    serviceStatus !== "active"
  ) {
    return (
      <CompliancePage
        eyebrow="INSPECTION PREPARATION"
        title="Evidence readiness"
        intro="A verified workspace is required to load inspection evidence."
        loading={false}
        footer="No evidence counts are available."
      />
    );
  }
  return (
    <EvidenceView
      key={JSON.stringify([session.user.id, organizationId, locationId, role, inspectorScopes])}
      grants={role === "inspector" ? inspectorScopes : null}
      organizationId={organizationId}
      locationId={locationId}
      locationName={locationName}
    />
  );
}

function EvidenceView({
  grants,
  organizationId,
  locationId,
  locationName,
}: {
  grants: string[] | null;
  organizationId: string;
  locationId: string | null;
  locationName: string | null;
}) {
  const load = useCallback(
    async (isCurrent: () => boolean): Promise<Evidence[]> => {
      const now = new Date();
      const today = operationalDay(now, "Europe/London");
      const first = operationalDate(now, "Europe/London", -89);
      const since = operationalDay(new Date(first + "T12:00:00Z"), "Europe/London").start;
      const scope = (table: string) => {
        const query = supabase
          .from(table)
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId);
        return locationId ? query.eq("location_id", locationId) : query;
      };
      if (grants) {
        const verify = await supabase.rpc("get_my_context");
        const live = verify.data;
        if (
          !isCurrent() ||
          verify.error ||
          live?.role !== "inspector" ||
          live.organization_id !== organizationId ||
          live.location_id !== locationId ||
          JSON.stringify(evidenceScopes(live.evidence_scopes)) !== JSON.stringify(grants)
        )
          throw Error("Inspector access changed");
      }
      const allowed = (key: string) => grants === null || grants.includes(key);
      const tasks: Promise<Evidence>[] = [];
      function add(
        label: string,
        query: PromiseLike<{ error: unknown; count: number | null }>,
        attention = false,
      ) {
        tasks.push(
          Promise.resolve(query).then((result) => {
            if (
              !isCurrent() ||
              result.error ||
              result.count === null ||
              !Number.isSafeInteger(result.count) ||
              result.count < 0
            )
              throw Error("Inspection evidence is incomplete");
            return {
              label,
              count: result.count,
              attention: attention ? result.count > 0 : undefined,
            };
          }),
        );
      }
      if (allowed("temperature"))
        add(
          "Temperature records (90 UK days)",
          scope("temperature_logs").gte("logged_at", since).lt("logged_at", today.end),
        );
      if (allowed("cleaning"))
        add(
          "Completed checks (90 UK days)",
          scope("checks")
            .eq("status", "completed")
            .gte("completed_at", since)
            .lt("completed_at", today.end),
        );
      if (allowed("training"))
        add("Verified training records", scope("training_records").not("verified_at", "is", null));
      if (allowed("allergens")) {
        const query = supabase
          .from("recipes")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId);
        add(
          "Recipes and allergen records",
          locationId ? query.or(`location_id.eq.${locationId},location_id.is.null`) : query,
        );
      }
      if (!grants)
        add(
          "Open corrective actions",
          scope("corrective_actions").not("status", "in", '("verified","closed")'),
          true,
        );
      if (grants && allowed("equipment")) add("Equipment", scope("assets"));
      if (grants && allowed("documents"))
        add("Evidence documents", scope("documents").is("archived_at", null));
      return Promise.all(tasks);
    },
    [organizationId, locationId, grants],
  );
  const { data: evidence, status, refresh } = useFocusedEvidence(load);
  const loading = status === "loading";
  const error = status === "error";

  return (
    <CompliancePage
      eyebrow="INSPECTION PREPARATION"
      title="Evidence readiness"
      intro={
        locationId
          ? `Visible records for ${locationName ?? "the selected site"}. Generate the evidence pack from the full workspace.`
          : "Visible records across your granted workspace access. Generate the evidence pack from the full workspace."
      }
      loading={loading}
      footer="Record counts reflect your access and do not establish compliance or predict a hygiene rating."
    >
      {status === "ready" && evidence.length === 0 && (
        <ComplianceCard
          title="No summary available"
          detail="Your access does not include these registers. Confirm your inspection scope with the business owner."
        />
      )}
      {error ? (
        <ComplianceCard
          title="Evidence unavailable"
          detail="Some records could not be verified. No readiness totals are shown."
        />
      ) : (
        (status === "ready" ? evidence : []).map((item) => (
          <ComplianceCard
            key={item.label}
            title={item.label}
            status={
              <Text
                style={[
                  complianceStyles.badge,
                  (item.attention ?? item.count === 0) && complianceStyles.warning,
                ]}
              >
                {item.count}
              </Text>
            }
          />
        ))
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Refresh inspection evidence"
        onPress={refresh}
        style={{ padding: 14, alignItems: "center" }}
      >
        <Text style={{ fontWeight: "700" }}>{error ? "Retry loading" : "Refresh evidence"}</Text>
      </Pressable>
    </CompliancePage>
  );
}
