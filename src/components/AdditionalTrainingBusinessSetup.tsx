import { useRef, useState } from "react";
import { Building2, Check, Loader2, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { useAuth } from "@/lib/auth";
import { getWebDemoRoleOptions } from "@/lib/web-demo-role-options";

export const ADDITIONAL_TRAINING_ORG = "d1000000-0000-4000-8000-000007000001";
export const ADDITIONAL_TRAINING_SITE = "d1000000-0000-4000-8000-000007000100";

export function validTrainingBusinessName(value: string) {
  const trimmed = value.trim();
  return (
    trimmed.length >= 2 &&
    trimmed.length <= 80 &&
    !Array.from(trimmed).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  );
}

export function AdditionalTrainingBusinessSetup({
  initialName,
  initialSite,
  reload,
}: {
  initialName: string;
  initialSite: string;
  reload: () => Promise<void>;
}) {
  const { user, refresh } = useAuth();
  const [name, setName] = useState(initialName);
  const [site, setSite] = useState(initialSite);
  const [busy, setBusy] = useState<"business" | "site" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const identity = getWebDemoRoleOptions().find(
    (option) =>
      option.training && option.id === "new-business:owner" && option.email === user?.email,
  );
  if (
    typeof window === "undefined" ||
    window.location.origin !== "https://demo.haccora.co.uk" ||
    !identity ||
    user?.role !== "owner" ||
    user.organizationId !== ADDITIONAL_TRAINING_ORG ||
    user.serviceStatus !== "active"
  ) {
    return null;
  }
  const save = async (kind: "business" | "site") => {
    const next = (kind === "business" ? name : site).trim();
    if (lock.current || !validTrainingBusinessName(next)) return;
    lock.current = true;
    setBusy(kind);
    setError("");
    setMessage("");
    try {
      // Revalidate the actor and server-owned seed metadata before writing.
      const verified = await supabase.auth.getUser();
      if (
        verified.error ||
        verified.data.user?.id !== user.id ||
        verified.data.user.app_metadata?.haccora_training_scenario !== "new-business" ||
        verified.data.user.app_metadata?.haccora_training_role !== "owner"
      ) {
        throw new Error("Verified training owner required.");
      }
      if (kind === "business") {
        const result = await supabase
          .from("organizations")
          .update({ name: next })
          .eq("id", ADDITIONAL_TRAINING_ORG)
          .eq("slug", "training-new-business")
          .select("id,name")
          .single();
        if (
          result.error ||
          result.data?.id !== ADDITIONAL_TRAINING_ORG ||
          result.data.name !== next
        ) {
          throw new Error("Business name not confirmed.");
        }
      } else {
        const result = await (supabase as any).rpc("manage_tenant_location", {
          p_action: "rename",
          p_location_id: ADDITIONAL_TRAINING_SITE,
          p_name: next,
          p_business_state: "England",
        });
        if (result.error || result.data !== ADDITIONAL_TRAINING_SITE) {
          throw new Error("Premises name not confirmed.");
        }
      }
      await refresh();
      await reload();
      setMessage(kind === "business" ? "Training business named." : "First premises named.");
    } catch {
      setError("The setup change could not be confirmed. Refresh and try again.");
    } finally {
      setBusy(null);
      lock.current = false;
    }
  };
  return (
    <section className="surface space-y-4 p-4 sm:p-6" aria-labelledby="training-setup-title">
      <div className="flex items-start gap-3">
        <Building2 className="mt-1 shrink-0 text-primary" size={22} />
        <div>
          <p className="eyebrow">Training exercise · additional business</p>
          <h2 id="training-setup-title" className="font-display text-xl">
            Set up your own fictional food business
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This reserved blank workspace already has training roles. Name the business and first
            premises, then add your team, checks and equipment using the normal tools below. Changes
            are shared with the current training cohort.
          </p>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 text-sm font-semibold">
          <label htmlFor="training-business-name">Business name</label>
          <input
            id="training-business-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            disabled={!!busy}
            className="block min-h-11 w-full rounded-lg border border-border bg-card px-3"
          />
          <button
            type="button"
            disabled={!!busy || !validTrainingBusinessName(name)}
            onClick={() => void save("business")}
            className="btn-secondary min-h-11 w-full"
          >
            {busy === "business" ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Check size={15} />
            )}
            Save business name
          </button>
        </div>
        <div className="space-y-2 text-sm font-semibold">
          <label htmlFor="training-premises-name">First premises name</label>
          <input
            id="training-premises-name"
            value={site}
            onChange={(event) => setSite(event.target.value)}
            maxLength={80}
            disabled={!!busy}
            className="block min-h-11 w-full rounded-lg border border-border bg-card px-3"
          />
          <button
            type="button"
            disabled={!!busy || !validTrainingBusinessName(site)}
            onClick={() => void save("site")}
            className="btn-secondary min-h-11 w-full"
          >
            {busy === "site" ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <MapPin size={15} />
            )}
            Save first premises
          </button>
        </div>
      </div>
      {message && (
        <p role="status" className="text-sm font-semibold text-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
