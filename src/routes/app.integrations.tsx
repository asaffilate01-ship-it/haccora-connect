import { DishbeeReceiptReview } from "@/components/DishbeeReceiptReview";
import { BusinessServicePrompt } from "@/components/BusinessServicePrompt";
import { PartnerPilotReview } from "@/components/PartnerPilotReview";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Ban,
  Camera,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  PlugZap,
  Send,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/haccora-client";
import { getPublicSupabaseConfig } from "@/integrations/supabase/config";
import { useAuth } from "@/lib/auth";
import {
  dishbeeDeliveryLabel,
  readDishbeeRuntime,
  validateDishbeeMappings,
  type DishbeeRuntime,
} from "@/lib/dishbee-connection";

export const Route = createFileRoute("/app/integrations")({ component: IntegrationsPage });

type Endpoint = {
  id: string;
  name: string;
  url: string;
  event_types: string[];
  enabled: boolean;
  failure_count: number;
  created_at: string;
};
type Delivery = {
  id: string;
  endpoint_id: string;
  event_id: string;
  event_type: string;
  status: string;
  attempts: number;
  created_at: string;
};
type Location = { id: string; name: string };
type DokuveraConnection = {
  id: string;
  location_id: string;
  dokuvera_project_id: string;
  project_label: string;
  enabled: boolean;
  created_at: string;
};

function IntegrationsPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !["owner", "manager"].includes(user.role)) return null;
  return (
    <IntegrationWorkspace
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`}
    />
  );
}

function IntegrationWorkspace() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestId = useRef(0);
  const endpointAction = useRef(false);
  const [endpointBusy, setEndpointBusy] = useState(false);
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [dokuveraConnections, setDokuveraConnections] = useState<DokuveraConnection[]>([]);
  const [dishbeeRuntime, setDishbeeRuntime] = useState<DishbeeRuntime | null>(null);
  const [dishbeeUnavailable, setDishbeeUnavailable] = useState(true);
  const [dishbeeSetupAvailable, setDishbeeSetupAvailable] = useState<boolean | null>(null);
  const [dishbeeTenantId, setDishbeeTenantId] = useState("");
  const [dishbeeMappings, setDishbeeMappings] = useState<Record<string, string>>({});
  const [dishbeeSecret, setDishbeeSecret] = useState<string | null>(null);
  const [dishbeeBusy, setDishbeeBusy] = useState(false);
  const dishbeeAction = useRef(false);
  const [name, setName] = useState("");
  const [dulcis, setDulcis] = useState(false);
  const [url, setUrl] = useState("");
  const [dokuveraLabel, setDokuveraLabel] = useState("");
  const [dokuveraProjectId, setDokuveraProjectId] = useState("");
  const [dokuveraLocationId, setDokuveraLocationId] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dokuveraBusy, setDokuveraBusy] = useState(false);
  const publicSupabaseUrl = getPublicSupabaseConfig().url?.replace(/\/$/, "") ?? "";
  const dokuveraCallbackUrl = publicSupabaseUrl
    ? `${publicSupabaseUrl}/functions/v1/dokuvera-webhook`
    : "Available after the production service URL is configured";
  const load = useCallback(async () => {
    const request = ++requestId.current;
    const isCurrent = () => request === requestId.current;
    setLoading(true);
    setLoadError(false);
    setDishbeeUnavailable(true);
    setDishbeeSetupAvailable(null);
    try {
      if (!organizationId) throw new Error("Workspace required");
      const [endpointResult, deliveryResult, locationResult, dokuveraResult, dishbeeResult] =
        await Promise.all([
          (supabase as any)
            .from("webhook_endpoints")
            .select("id,name,url,event_types,enabled,failure_count,created_at")
            .eq("organization_id", organizationId)
            .order("created_at", { ascending: false }),
          (supabase as any)
            .from("webhook_deliveries")
            .select("id,endpoint_id,event_id,event_type,status,attempts,created_at")
            .eq("organization_id", organizationId)
            .order("created_at", { ascending: false })
            .limit(25),
          (supabase as any)
            .from("locations")
            .select("id,name")
            .eq("organization_id", organizationId)
            .eq("is_active", true)
            .order("name"),
          (supabase as any)
            .from("dokuvera_connections")
            .select("id,location_id,dokuvera_project_id,project_label,enabled,created_at")
            .eq("organization_id", organizationId)
            .order("created_at", { ascending: false }),
          readDishbeeRuntime(() =>
            (supabase as any).rpc("get_my_dishbee_runtime", { p_organization: organizationId }),
          ),
        ]);
      if (!isCurrent()) return;
      if (
        [endpointResult, deliveryResult, locationResult, dokuveraResult].some(
          (result) => result.error || !Array.isArray(result.data),
        )
      ) {
        throw new Error("Integration evidence unavailable");
      }
      setEndpoints(endpointResult.data as Endpoint[]);
      setDeliveries(deliveryResult.data as Delivery[]);
      setLocations(locationResult.data as Location[]);
      setDokuveraConnections(dokuveraResult.data as DokuveraConnection[]);
      setDokuveraLocationId((current) =>
        locationResult.data.some((row: Location) => row.id === current)
          ? current
          : (locationResult.data[0]?.id ?? ""),
      );
      const runtime = dishbeeResult.runtime;
      setDishbeeUnavailable(!dishbeeResult.available);
      setDishbeeSetupAvailable(dishbeeResult.setupAvailable);
      setDishbeeRuntime(runtime);
      setDishbeeTenantId(runtime?.dishbeeTenantId ?? "");
      setDishbeeMappings(
        Object.fromEntries(
          (runtime?.locations ?? [])
            .filter((row) => row.active)
            .map((row) => [row.haccoraLocationId, row.dishbeeLocationId]),
        ),
      );
    } catch {
      if (isCurrent()) {
        setEndpoints([]);
        setDeliveries([]);
        setLocations([]);
        setDokuveraConnections([]);
        setDishbeeRuntime(null);
        setDishbeeUnavailable(true);
        setDishbeeSetupAvailable(null);
        setDishbeeTenantId("");
        setDishbeeMappings({});
        setLoadError(true);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [organizationId]);
  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);
  const destination = dulcis
    ? "https://dulciscakes.com/api/public/webhooks/haccora-test/" + url.trim()
    : url.trim();
  const validDestination = dulcis
    ? /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(url.trim())
    : destination.startsWith("https://");
  const create = async () => {
    if (loading || loadError || busy || !validDestination || secret) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("integration-admin", {
      body: {
        action: "create_endpoint",
        name,
        url: destination,
        event_types: dulcis
          ? ["integration.test"]
          : ["corrective_actions.insert", "corrective_actions.update", "workflow_runs.update"],
      },
    });
    setBusy(false);
    if (error || !data?.signing_secret) toast.error("Endpoint could not be created.");
    else {
      setSecret(data.signing_secret);
      setName("");
      setUrl("");
      setDulcis(false);
      void load();
    }
  };
  const manageEndpoint = async (id: string, action: "test_endpoint" | "disable_endpoint") => {
    if (endpointAction.current || loading || loadError) return;
    if (!endpoints.some((endpoint) => endpoint.id === id && endpoint.enabled)) return;
    if (action === "disable_endpoint" && !confirm("Disable this endpoint?")) return;
    endpointAction.current = true;
    setEndpointBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("integration-admin", {
        body: { action, endpoint_id: id },
      });
      if (error || data?.ok !== true) throw new Error("Endpoint operation not confirmed");
      if (action === "test_endpoint" && !data.event_id) {
        throw new Error("Test not confirmed");
      }
      toast.success(action === "test_endpoint" ? "Signed test queued." : "Endpoint disabled.");
      await load();
    } catch {
      toast.error("Endpoint operation could not be confirmed.");
    } finally {
      endpointAction.current = false;
      setEndpointBusy(false);
    }
  };
  const connectDokuvera = async () => {
    if (loading || loadError || dokuveraBusy) return;
    setDokuveraBusy(true);
    const { data, error } = await supabase.functions.invoke("dokuvera-admin", {
      body: {
        action: "create_connection",
        location_id: dokuveraLocationId,
        dokuvera_project_id: dokuveraProjectId.trim(),
        project_label: dokuveraLabel.trim(),
      },
    });
    setDokuveraBusy(false);
    if (error || !data?.connection) {
      toast.error(
        data?.error === "integration_not_in_plan"
          ? "Dokuvera needs an integrations-enabled subscription or platform override."
          : "The Dokuvera project could not be connected.",
      );
      return;
    }
    setDokuveraLabel("");
    setDokuveraProjectId("");
    toast.success("Dokuvera project connected to this premises.");
    void load();
  };
  const disableDokuvera = async (connectionId: string) => {
    if (!confirm("Disable this Dokuvera connection? Existing evidence will remain available."))
      return;
    const { error } = await supabase.functions.invoke("dokuvera-admin", {
      body: { action: "disable_connection", connection_id: connectionId },
    });
    if (error) toast.error("The connection could not be disabled.");
    else {
      toast.success("Dokuvera connection disabled. Existing evidence was retained.");
      void load();
    }
  };

  const configureDishbeeRuntime = async () => {
    if (loading || loadError || dishbeeUnavailable || dishbeeBusy || dishbeeAction.current) {
      return;
    }
    if (dishbeeSetupAvailable !== true) return;
    if (!user?.organizationId || user.role !== "owner" || user.serviceStatus !== "active") {
      toast.error("Only an active organisation owner can connect Dishbee.");
      return;
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        dishbeeTenantId.trim(),
      )
    ) {
      toast.error("Enter the Dishbee tenant UUID.");
      return;
    }
    const validation = validateDishbeeMappings(locations, dishbeeMappings);
    if (!validation.ok) {
      toast.error(validation.message);
      return;
    }
    if (
      !confirm(
        dishbeeRuntime?.connectionId
          ? "Rotate the existing token and replace live mappings? Verify the intended premises first. Dishbee must be updated immediately to restore delivery."
          : "Configure this live receiver only for authorised premises? Connection setup does not verify event delivery. Confirm the intended Dishbee tenant and premises first.",
      )
    ) {
      return;
    }
    dishbeeAction.current = true;
    setDishbeeBusy(true);
    try {
      const latest = await readDishbeeRuntime(() =>
        (supabase as any).rpc("get_my_dishbee_runtime", { p_organization: user.organizationId }),
      );
      if (
        !latest.available ||
        latest.setupAvailable !== true ||
        JSON.stringify(latest.runtime) !== JSON.stringify(dishbeeRuntime)
      ) {
        toast.error("Dishbee setup permission or connection changed. Review the latest status.");
        await load();
        return;
      }
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const rawToken =
        "hcr_" +
        Array.from(bytes)
          .map((byte) => byte.toString(16).padStart(2, "0"))
          .join("");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
      const tokenHash = Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      const { error } = await (supabase as any).rpc("configure_my_dishbee_runtime", {
        p_organization: user.organizationId,
        p_dishbee_tenant: dishbeeTenantId.trim(),
        p_token_hash: tokenHash,
        p_locations: validation.mappings,
        p_status: "live",
      });
      if (error) {
        toast.error(
          error.message?.includes("MFA")
            ? "Complete MFA, then reconnect Dishbee."
            : "Dishbee setup could not be confirmed. Refresh before retrying.",
        );
        return;
      }
      setDishbeeSecret(rawToken);
      toast.success("Dishbee configured. Save the token in Dishbee and verify event delivery.");
      await load();
    } catch {
      toast.error("Dishbee setup could not be confirmed. Refresh before retrying.");
    } finally {
      dishbeeAction.current = false;
      setDishbeeBusy(false);
    }
  };
  const dishbeeSetupDisabled =
    dishbeeUnavailable ||
    dishbeeSetupAvailable !== true ||
    dishbeeBusy ||
    user?.role !== "owner" ||
    user.serviceStatus !== "active";

  if (loading || loadError) {
    return (
      <div className="space-y-4 p-5 md:p-10">
        <h1>Connected systems</h1>
        {loadError ? (
          <div role="alert" className="surface space-y-3 p-4">
            <p>Integration status is unavailable. No disconnected state has been assumed.</p>
            <button type="button" className="btn-secondary min-h-11" onClick={() => void load()}>
              Retry loading
            </button>
          </div>
        ) : (
          <p role="status">Loading integration status…</p>
        )}
      </div>
    );
  }
  return (
    <div className="p-5 md:p-10 space-y-6">
      <div>
        <div className="eyebrow">{"Integrations"}</div>
        <h1 className="mt-1 text-3xl md:text-4xl">{"Connected systems"}</h1>
        <p className="mt-1 text-muted-foreground">
          {"Connect verified capture evidence and send signed operational events."}
        </p>
      </div>
      <details className="my-4 min-w-0 rounded-xl border p-4">
        <summary className="cursor-pointer py-2 text-sm font-semibold">
          Staff display reminders
        </summary>
        <p className="my-2 max-w-prose text-sm leading-6">
          Prepare a staff briefing without sharing temperatures, incidents or compliance records.
          Choose the workspace and audience in Omniqora. A second reviewer must approve the notice.
        </p>
        <a
          className="inline-flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2"
          href="https://omniqora.itechlounge.co.uk/app/connected-operations#screens/staff"
          target="_blank"
          rel="noopener noreferrer"
        >
          Prepare notice in Omniqora ↗
        </a>
      </details>
      {organizationId && user?.locationId && dishbeeRuntime && !dishbeeUnavailable && (
        <DishbeeReceiptReview
          key={dishbeeRuntime.connectionId}
          org={organizationId}
          site={user.locationId}
          connection={dishbeeRuntime.connectionId}
        />
      )}
      <PartnerPilotReview
        locations={locations}
        available={!dishbeeUnavailable}
        runtime={dishbeeRuntime}
      />
      <section className="surface overflow-hidden">
        <div className="border-b border-border bg-secondary/30 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                <PlugZap size={20} />
              </span>
              <div>
                <h2 className="font-display text-xl">Dishbee operational sync</h2>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                  Connect Dishbee restaurant operations to this Haccora workspace. Temperature,
                  cleaning/checklist, waste, supplier, allergen, incident and corrective-action
                  events are projected into Haccora with tenant and premises isolation.
                </p>
              </div>
            </div>
            <span
              className={
                "rounded-full px-3 py-1 text-[11px] font-black uppercase " +
                (!dishbeeUnavailable &&
                dishbeeRuntime?.status === "live" &&
                !dishbeeRuntime.lastError
                  ? "bg-secondary text-foreground"
                  : "bg-amber-100 text-amber-900")
              }
            >
              {dishbeeUnavailable ? "Status unavailable" : dishbeeDeliveryLabel(dishbeeRuntime)}
            </span>
          </div>
        </div>
        {dishbeeUnavailable && (
          <div role="alert" className="m-5 space-y-2 rounded-xl border border-border p-4">
            <p className="text-sm">
              Dishbee connection evidence is unavailable. Setup and token rotation are disabled
              until the current connection can be verified. Other verified systems are shown below.
            </p>
            <button type="button" className="btn-secondary min-h-11" onClick={() => void load()}>
              Retry connection status
            </button>
          </div>
        )}
        {!dishbeeUnavailable && dishbeeSetupAvailable !== true && (
          <div role="status" className="m-5 space-y-2 rounded-xl border border-border p-4">
            <p className="text-sm font-semibold">
              {dishbeeSetupAvailable === false
                ? "Read-only connection status"
                : "Setup not verified"}
            </p>
            <p className="text-sm text-muted-foreground">
              Connection evidence is available, but setup and token rotation require a separately
              verified activation capability.
            </p>
            <button type="button" className="btn-secondary min-h-11" onClick={() => void load()}>
              Check status again
            </button>
          </div>
        )}
        <div className="grid gap-6 p-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,0.8fr)]">
          <div className="space-y-4">
            <label className="text-xs font-bold text-muted-foreground">
              Dishbee tenant UUID
              <input
                disabled={dishbeeSetupDisabled}
                value={dishbeeTenantId}
                onChange={(event) => setDishbeeTenantId(event.target.value)}
                placeholder="00000000-0000-0000-0000-000000000000"
                className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 font-mono text-xs"
              />
            </label>
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                Premises mapping
              </div>
              <div className="mt-2 space-y-2">
                {locations.map((location) => (
                  <label
                    key={location.id}
                    className="grid gap-2 rounded-xl border border-border p-3 text-xs md:grid-cols-[12rem_1fr] md:items-center"
                  >
                    <span className="font-bold">{location.name}</span>
                    <input
                      disabled={dishbeeSetupDisabled}
                      value={dishbeeMappings[location.id] ?? ""}
                      onChange={(event) =>
                        setDishbeeMappings((current) => ({
                          ...current,
                          [location.id]: event.target.value,
                        }))
                      }
                      placeholder="Dishbee location UUID"
                      className="min-h-10 rounded-lg border border-input bg-background px-3 font-mono text-[11px]"
                    />
                  </label>
                ))}
              </div>
            </div>
            <button
              disabled={dishbeeSetupDisabled}
              onClick={() => void configureDishbeeRuntime()}
              className="min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50"
            >
              {dishbeeBusy ? (
                <Loader2 className="mr-2 inline animate-spin" size={16} />
              ) : (
                <PlugZap className="mr-2 inline" size={16} />
              )}
              {dishbeeSetupAvailable !== true
                ? "Setup unavailable"
                : dishbeeRuntime?.status === "live"
                  ? "Rotate token & update mapping"
                  : "Connect Dishbee"}
            </button>
            <p className="text-xs text-muted-foreground">
              Haccora stores only the SHA-256 hash of the token. The raw token is shown once and
              must be saved into the Dishbee landlord Vault connection. Re-running setup rotates it.
            </p>
          </div>
          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-secondary/20 p-4">
              <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                Runtime health
              </div>
              <div className="mt-2 text-sm font-bold">
                {dishbeeUnavailable ? "Status unavailable" : dishbeeDeliveryLabel(dishbeeRuntime)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Last event:{" "}
                {dishbeeUnavailable
                  ? "Not verified"
                  : dishbeeRuntime?.lastEventAt
                    ? new Date(dishbeeRuntime.lastEventAt).toLocaleString("en-GB", {
                        timeZone: "Europe/London",
                      })
                    : "none yet"}
              </p>
              {dishbeeRuntime?.lastError && (
                <p className="mt-2 text-xs text-destructive">
                  Review the delivery issue in Dishbee before relying on synced evidence.
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                A saved connection alone does not prove that events are reaching this premises.
              </p>
            </div>
            {dishbeeSecret && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
              >
                <div className="font-bold">Copy this Dishbee token now</div>
                <p className="mt-1 text-xs">It will not be shown again after you dismiss it.</p>
                <div className="mt-3 flex gap-2">
                  <code className="min-w-0 flex-1 overflow-auto rounded-lg bg-white p-3 text-[10px]">
                    {dishbeeSecret}
                  </code>
                  <button
                    onClick={() => void navigator.clipboard.writeText(dishbeeSecret)}
                    className="rounded-lg border border-amber-300 bg-white px-3"
                    aria-label="Copy Dishbee token"
                  >
                    <Copy size={16} />
                  </button>
                </div>
                <button
                  onClick={() => setDishbeeSecret(null)}
                  className="mt-3 text-xs font-bold underline"
                >
                  I saved it
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="surface overflow-hidden">
        <div className="border-b border-border bg-secondary/30 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                <Camera size={20} />
              </span>
              <div>
                <h2 className="font-display text-xl">Dokuvera evidence capture</h2>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                  Photos, video, GPS, capture time, written notes and voice transcripts are copied
                  into private Haccora evidence storage after a signed delivery.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-black uppercase text-emerald-900">
              Signed evidence required
            </span>
          </div>
        </div>
        <div className="grid gap-6 p-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,0.8fr)]">
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-xs font-bold text-muted-foreground">
                Project name
                <input
                  value={dokuveraLabel}
                  onChange={(event) => setDokuveraLabel(event.target.value)}
                  placeholder="Kitchen compliance survey"
                  className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="text-xs font-bold text-muted-foreground">
                Dokuvera project ID
                <input
                  value={dokuveraProjectId}
                  onChange={(event) => setDokuveraProjectId(event.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 font-mono text-xs text-foreground"
                />
              </label>
              <label className="text-xs font-bold text-muted-foreground md:col-span-2">
                Haccora premises
                <select
                  value={dokuveraLocationId}
                  onChange={(event) => setDokuveraLocationId(event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
                >
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button
              disabled={
                dokuveraBusy ||
                !dokuveraLocationId ||
                dokuveraLabel.trim().length < 2 ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
                  dokuveraProjectId.trim(),
                )
              }
              onClick={() => void connectDokuvera()}
              className="min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50"
            >
              {dokuveraBusy ? (
                <Loader2 className="inline animate-spin" size={17} />
              ) : (
                "Connect project"
              )}
            </button>
            <div className="rounded-xl border border-border bg-secondary/20 p-4">
              <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                Dokuvera callback URL
              </div>
              <div className="mt-2 flex gap-2">
                <code className="min-w-0 flex-1 overflow-auto rounded-lg bg-background p-3 text-xs">
                  {dokuveraCallbackUrl}
                </code>
                <button
                  disabled={!publicSupabaseUrl}
                  onClick={() => void navigator.clipboard.writeText(dokuveraCallbackUrl)}
                  className="min-h-11 rounded-lg border border-border bg-background px-3 disabled:opacity-50"
                  aria-label="Copy Dokuvera callback URL"
                >
                  <Copy size={16} />
                </button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                The shared signing secret is set only in the two server environments; it is never
                exposed here or stored in a browser.
              </p>
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
              Connected projects
            </div>
            {dokuveraConnections.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                No Dokuvera projects connected for {user?.organizationName ?? "this business"}.
              </div>
            ) : (
              <ul className="space-y-2">
                {dokuveraConnections.map((connection) => {
                  const location = locations.find((item) => item.id === connection.location_id);
                  return (
                    <li key={connection.id} className="rounded-xl border border-border p-4">
                      <div className="flex items-start gap-3">
                        <MapPin size={17} className="mt-0.5 shrink-0 text-primary" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold">
                            {connection.project_label}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {location?.name ?? "Premises"}
                          </div>
                          <code className="mt-2 block truncate text-[10px] text-muted-foreground">
                            {connection.dokuvera_project_id}
                          </code>
                        </div>
                        {connection.enabled ? (
                          <button
                            onClick={() => void disableDokuvera(connection.id)}
                            className="min-h-10 rounded-lg border border-border px-3 text-xs font-bold text-muted-foreground hover:text-destructive"
                          >
                            <Ban className="mr-1 inline" size={13} /> Disable
                          </button>
                        ) : (
                          <span className="rounded-full bg-secondary px-2 py-1 text-[10px] font-black uppercase">
                            Disabled
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
      <div className="pt-2">
        <h2 className="font-display text-2xl">Outbound signed webhooks</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Idempotent events with HMAC signatures, retry tracking and dead-letter status. A queued
          test is not confirmation that the receiver accepted it.
        </p>
      </div>
      {secret && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
        >
          <div className="flex gap-2 font-bold">
            <ShieldAlert size={18} />
            {"Save this secret now"}
          </div>
          <p className="mt-1 text-sm">{"It is shown once and stored encrypted."}</p>
          <div className="mt-3 flex gap-2">
            <code className="min-w-0 flex-1 overflow-auto rounded-lg bg-white p-3 text-xs">
              {secret}
            </code>
            <button
              onClick={() => void navigator.clipboard.writeText(secret)}
              className="rounded-lg border border-amber-300 bg-white px-3"
            >
              <Copy size={16} />
            </button>
          </div>
          <button onClick={() => setSecret(null)} className="mt-3 text-xs font-bold underline">
            {"I saved it"}
          </button>
        </div>
      )}
      <section className="surface p-5 space-y-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground">
            <PlugZap size={18} />
          </span>
          <div className="font-display text-xl">{"Add endpoint"}</div>
        </div>
        <label className="flex min-h-12 gap-3 items-center font-semibold">
          <input
            type="checkbox"
            checked={dulcis}
            disabled={busy || !!secret}
            onChange={(e) => {
              setDulcis(e.target.checked);
              setName(e.target.checked ? "Dulcis · signed test" : "");
              setUrl("");
            }}
          />
          Dulcis Cakes · signed test only
        </label>
        {dulcis && (
          <p className="text-sm">
            Use the approved supplier endpoint UUID. Store the signing secret in Dulcis server
            configuration, then choose Test and compare the event ID with the supplier receipt. No
            orders, lots or allergen records are shared.
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          <input
            aria-label="Endpoint name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={"Name"}
            className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
          />
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-label={dulcis ? "Dulcis endpoint UUID" : "Endpoint URL"}
            placeholder={dulcis ? "Supplier endpoint UUID" : "https://example.com/haccora"}
            inputMode="url"
            className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
          />
        </div>
        <button
          disabled={busy || !!secret || name.trim().length < 2 || !validDestination}
          onClick={() => void create()}
          className="min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50"
        >
          {busy ? <Loader2 className="inline animate-spin" /> : "Create endpoint"}
        </button>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="surface overflow-hidden">
          <div className="border-b border-border p-5 font-display text-xl">{"Endpoints"}</div>
          {endpoints.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">{"No endpoints."}</div>
          ) : (
            <ul className="divide-y divide-border">
              {endpoints.map((endpoint) => (
                <li key={endpoint.id} className="p-4 flex gap-3">
                  <Webhook size={18} />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{endpoint.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{endpoint.url}</div>
                    <div className="mt-1 text-xs">
                      {endpoint.enabled ? (
                        <span className="text-success">
                          <CheckCircle2 className="mr-1 inline" size={12} />
                          {endpoint.event_types?.length === 1 &&
                          endpoint.event_types[0] === "integration.test"
                            ? "Test only"
                            : "Active"}
                        </span>
                      ) : (
                        "Disabled"
                      )}{" "}
                      · {endpoint.failure_count} {"failures"}
                    </div>
                  </div>
                  {endpoint.enabled && (
                    <div className="flex shrink-0 flex-col gap-2">
                      <button
                        type="button"
                        disabled={endpointBusy}
                        onClick={() => void manageEndpoint(endpoint.id, "test_endpoint")}
                        className="min-h-10 rounded-xl border border-border px-3 text-xs font-bold"
                      >
                        <Send className="mr-1 inline" size={13} />
                        Test
                      </button>
                      <button
                        type="button"
                        disabled={endpointBusy}
                        onClick={() => void manageEndpoint(endpoint.id, "disable_endpoint")}
                        className="min-h-10 rounded-xl border border-border px-3 text-xs font-bold"
                      >
                        <Ban className="mr-1 inline" size={13} />
                        Disable
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="surface overflow-hidden">
          <div className="border-b border-border p-5 font-display text-xl">
            Recent deliveries (up to 25)
          </div>
          <ul className="divide-y divide-border">
            {deliveries.map((delivery) => (
              <li key={delivery.id} className="p-4">
                <div className="flex justify-between gap-3">
                  <span className="text-sm font-bold">{delivery.event_type}</span>
                  <span className="rounded-full bg-secondary px-2 py-1 text-[10px] font-black uppercase">
                    {delivery.status}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  <div className="break-all">
                    {endpoints.find((e) => e.id === delivery.endpoint_id)?.name ||
                      "Endpoint unavailable"}{" "}
                    · {delivery.event_id}
                  </div>
                  {"Attempts"}: {delivery.attempts} ·{" "}
                  {new Date(delivery.created_at).toLocaleString("en-GB")}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <BusinessServicePrompt
        services={["omni-intelligence", "dishbee", "omni-comms"]}
        title="Connect your business tools"
      />
    </div>
  );
}
