import scenarios from "../shared/uk-demo-scenarios.json" with { type: "json" };
import { requireDemoEnvironment } from "./demo-client-config.mjs";

export const trainingScenarios = scenarios;
export const trainingRoles = ["owner", "manager", "chef", "staff", "inspector"];
export const HACCORA_UK_PRODUCTION_REF = "dbjbhemmtdkzulsxfvmi";

export function validateTrainingTarget(url, productionRef) {
  const match = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(url ?? "");
  return (
    Boolean(match) &&
    productionRef === HACCORA_UK_PRODUCTION_REF &&
    match[1] !== HACCORA_UK_PRODUCTION_REF
  );
}

export function trainingEnvironment() {
  const config = requireDemoEnvironment();
  const env = process.env;
  const ref = env.DEMO_PRODUCTION_PROJECT_REF?.trim().toLowerCase();
  const match = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(config.url);
  if (
    env.DEMO_TRAINING_CONFIRM !== "HACCORA_ISOLATED_TRAINING_ONLY" ||
    !match ||
    !ref ||
    !/^[a-z0-9]{20}$/.test(ref) ||
    match[1] === ref ||
    !validateTrainingTarget(config.url, ref)
  ) {
    throw new Error(
      "A separate disposable training project and explicit confirmation are required.",
    );
  }
  const code = env.DEMO_TRAINING_CODE;
  if (!code || code.length < 16 || code === env.DEMO_PASSWORD || code === env.DEMO_OWNER_PASSWORD) {
    throw new Error(
      "Use a private training code distinct from operator credentials (16+ characters).",
    );
  }
  const domain = env.DEMO_EMAIL_DOMAIN?.trim().toLowerCase();
  if (!domain || !/^[a-z0-9.-]+\.test$/.test(domain)) {
    throw new Error("Training requires a reserved .test email domain.");
  }
  if (env.DEMO_OWNER_EMAIL && !env.DEMO_OWNER_EMAIL.toLowerCase().endsWith("@" + domain)) {
    throw new Error("Training owner override must use the configured fictional email domain.");
  }
  return { ...config, code, domain };
}

export function trainingId(slot, suffix) {
  if (
    !Number.isInteger(slot) ||
    slot < 1 ||
    slot > 7 ||
    !Number.isInteger(suffix) ||
    suffix < 0 ||
    suffix >= 1000000
  ) {
    throw new Error("Invalid training fixture identity.");
  }
  return `d1000000-0000-4000-8000-${String(slot * 1000000 + suffix).padStart(12, "0")}`;
}

export function trainingEmail(scenario, role, domain) {
  if (!trainingRoles.includes(role)) throw new Error("Unknown training role.");
  return `training-${scenario.id}-${role}@${domain}`;
}

export function selectedScenarios(extraName) {
  const name = extraName?.trim();
  if (name && (name.length < 2 || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name))) {
    throw new Error("Additional business name must contain 2–80 printable characters.");
  }
  return scenarios
    .filter((scenario) => scenario.id !== "new-business" || name)
    .map((scenario) => (scenario.id === "new-business" ? { ...scenario, name } : scenario));
}
