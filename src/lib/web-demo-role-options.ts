import { getPublicSupabaseConfig } from "@/integrations/supabase/config";
import { demoRoleOptions, DEMO_ROLES } from "@/lib/demo-role-selection";
import scenarios from "../../shared/uk-demo-scenarios.json";

export function getWebDemoRoleOptions() {
  if (typeof window === "undefined") return [];
  const options = demoRoleOptions({
    enabled: import.meta.env.VITE_DEMO_ROLE_SELECTION,
    actualAppOrigin: window.location.origin,
    allowedAppOrigin: import.meta.env.VITE_DEMO_APP_ORIGIN,
    actualSupabaseUrl: getPublicSupabaseConfig().url,
    allowedSupabaseUrl: import.meta.env.VITE_DEMO_SUPABASE_URL,
    productionProjectRef: import.meta.env.VITE_DEMO_PRODUCTION_PROJECT_REF,
    emailDomain: import.meta.env.VITE_DEMO_EMAIL_DOMAIN,
    ownerEmail: import.meta.env.VITE_DEMO_OWNER_EMAIL,
  });
  const standard = options.map((role) => ({
    ...role,
    id: String(role.id),
    label: String(role.label),
    description: String(role.description),
    group: role.platform ? "Protected platform dashboards" : "Original acceptance business",
    training: false,
  }));
  const domain = String(import.meta.env.VITE_DEMO_EMAIL_DOMAIN ?? "")
    .trim()
    .toLowerCase();
  if (
    !options.length ||
    import.meta.env.VITE_DEMO_TRAINING_ENABLED !== "true" ||
    !/^[a-z0-9.-]+\.test$/.test(domain)
  )
    return standard;
  const roles = DEMO_ROLES.filter((role) => !role.platform && role.id !== "isolation_owner");
  return [
    ...scenarios
      .filter(
        (scenario) =>
          scenario.id !== "new-business" || import.meta.env.VITE_DEMO_TRAINING_CUSTOM === "true",
      )
      .flatMap((scenario) =>
        roles.map((role) => ({
          ...role,
          id: `${scenario.id}:${role.id}`,
          label: String(role.label),
          description: String(role.description),
          email: `training-${scenario.id}-${role.id}@${domain}`,
          group: `${scenario.name} · ${scenario.type}`,
          training: true,
        })),
      ),
    ...standard.filter((role) => role.platform),
  ];
}
