import { demoRoleOptions } from "./demo-role-selection";
import scenarios from "./training-scenarios.json";

export function getNativeDemoRoleOptions() {
  const options = demoRoleOptions({
    enabled: process.env.EXPO_PUBLIC_DEMO_ROLE_SELECTION,
    actualAppOrigin: process.env.EXPO_PUBLIC_WEB_APP_URL,
    allowedAppOrigin: process.env.EXPO_PUBLIC_DEMO_APP_ORIGIN,
    actualSupabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    allowedSupabaseUrl: process.env.EXPO_PUBLIC_DEMO_SUPABASE_URL,
    productionProjectRef: process.env.EXPO_PUBLIC_DEMO_PRODUCTION_PROJECT_REF,
    emailDomain: process.env.EXPO_PUBLIC_DEMO_EMAIL_DOMAIN,
    ownerEmail: process.env.EXPO_PUBLIC_DEMO_OWNER_EMAIL,
    native: true,
  });
  const standard = options.map((role) => ({
    ...role,
    id: String(role.id),
    label: String(role.label),
    description: String(role.description),
    group: "Original acceptance business",
    training: false,
  }));
  const domain = (process.env.EXPO_PUBLIC_DEMO_EMAIL_DOMAIN ?? "").trim().toLowerCase();
  if (
    !options.length ||
    process.env.EXPO_PUBLIC_DEMO_TRAINING_ENABLED !== "true" ||
    !/^[a-z0-9.-]+\.test$/.test(domain)
  )
    return standard;
  const roles = standard.filter((role) => role.id !== "isolation_owner");
  return scenarios
    .filter(
      (scenario) =>
        scenario.id !== "new-business" ||
        process.env.EXPO_PUBLIC_DEMO_TRAINING_CUSTOM === "true",
    )
    .flatMap((scenario) =>
      roles.map((role) => ({
        ...role,
        id: `${scenario.id}:${role.id}`,
        email: `training-${scenario.id}-${role.id}@${domain}`,
        group: `${scenario.name} · ${scenario.type}`,
        training: true,
      })),
    );
}
