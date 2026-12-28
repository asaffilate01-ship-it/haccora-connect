import { publicContactUrl, publicLegalValue } from "./public-launch-values";
import { VAPID_PUBLIC_KEY } from "@/lib/web-push";

const clientEnv = import.meta.env as Record<string, string | boolean | undefined>;
const value = (name: string) => {
  const raw = clientEnv[name];
  const text = typeof raw === "string" && raw.trim() ? raw.trim() : null;
  return name.startsWith("VITE_LEGAL_") ? publicLegalValue(name, text) : text;
};
const httpsUrl = (name: string) => publicContactUrl(value(name));

// Confirmed UK registered office and company details. Approval remains explicit.
const COMPANY_DOMAIN = "haccora.co.uk";
const withDefault = (name: string, fallback: string) => value(name) ?? fallback;

export const PUBLIC_CONFIG = {
  legal: {
    companyName: withDefault("VITE_LEGAL_COMPANY_NAME", "ITECHLOUNGE LTD"),
    tradingName: withDefault("VITE_LEGAL_TRADING_NAME", "Haccora"),
    addressLine1: withDefault(
      "VITE_LEGAL_ADDRESS_LINE_1",
      "3rd Floor 45 Albemarle Street, Mayfair",
    ),
    postalCity: withDefault("VITE_LEGAL_POSTAL_CITY", "London, England, W1S 4JL"),
    registeredIn: withDefault("VITE_LEGAL_REGISTERED_IN", "England and Wales"),
    companyNumber: withDefault("VITE_LEGAL_COMPANY_NUMBER", "17447177"),
    email: withDefault("VITE_LEGAL_EMAIL", `support@${COMPANY_DOMAIN}`),
    phone: value("VITE_LEGAL_PHONE"),
    vatId: value("VITE_LEGAL_VAT_ID"),
    icoRegistration: value("VITE_LEGAL_ICO_REGISTRATION"),
  },
  supportUrl: clientEnv.VITE_SUPPORT_URL
    ? httpsUrl("VITE_SUPPORT_URL")
    : "https://haccora.co.uk/help",
  statusUrl: clientEnv.VITE_STATUS_URL
    ? httpsUrl("VITE_STATUS_URL")
    : "https://haccora.co.uk/status",
};

export const TRADING_STATEMENT = `${PUBLIC_CONFIG.legal.tradingName} is a trading name of ${PUBLIC_CONFIG.legal.companyName}.`;

const requiredLegalIdentity = [
  PUBLIC_CONFIG.legal.companyName,
  PUBLIC_CONFIG.legal.addressLine1,
  PUBLIC_CONFIG.legal.postalCity,
  PUBLIC_CONFIG.legal.registeredIn,
  PUBLIC_CONFIG.legal.companyNumber,
  PUBLIC_CONFIG.legal.email,
  PUBLIC_CONFIG.legal.phone,
];

// Defaults cover omitted identity settings. A supplied invalid override still
// needs correction before the public legal pages can be marked approved.
const validIdentityOverrides = [
  "VITE_LEGAL_ADDRESS_LINE_1",
  "VITE_LEGAL_POSTAL_CITY",
  "VITE_LEGAL_COMPANY_NUMBER",
  "VITE_LEGAL_COMPANY_NAME",
  "VITE_LEGAL_REGISTERED_IN",
  "VITE_LEGAL_EMAIL",
].every((name) => !String(clientEnv[name] ?? "").trim() || Boolean(value(name)));

export const legalIdentityComplete = requiredLegalIdentity.every(Boolean) && validIdentityOverrides;
export const legalPublishReady =
  legalIdentityComplete && value("VITE_LEGAL_CONTENT_APPROVED") === "true";

export const PUBLIC_LAUNCH_READINESS = {
  legalIdentityComplete,
  legalPublishReady,
  supportConfigured: Boolean(PUBLIC_CONFIG.supportUrl),
  statusConfigured: Boolean(PUBLIC_CONFIG.statusUrl),
  browserPushConfigured: Boolean(VAPID_PUBLIC_KEY),
};
