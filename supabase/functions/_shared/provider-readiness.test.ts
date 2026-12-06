import { evaluateProviderConfiguration } from "./provider-readiness.ts";

const productionEnvironment: Record<string, string> = {
  PUBLIC_APP_URL: "https://app.haccora.co.uk",
  ALLOWED_ORIGINS: "https://haccora.co.uk,https://app.haccora.co.uk",
  RESEND_API_KEY: "re_production_key_123456",
  NOTIFICATION_FROM_EMAIL: "Haccora Alerts <alerts@haccora.co.uk>",
  EXPO_ACCESS_TOKEN: "expo_production_token_1234567890",
  WEB_PUSH_GATEWAY_URL: "https://push.haccora.co.uk/send",
  WEB_PUSH_GATEWAY_TOKEN: "push_gateway_token_123456789012345",
  MALWARE_SCAN_URL: "https://app.haccora.co.uk/api/public/malware-scan",
  MALWARE_SCAN_TOKEN: "malware_token_1234567890",
  VIRUSTOTAL_API_KEY: "virus_total_key_1234567890",
  PAYMENTS_RUNTIME_PROVIDER: "lovable",
  PAYMENTS_ENVIRONMENT: "live",
  PAYMENTS_WEBHOOK_URL: "https://app.haccora.co.uk/api/public/payments/webhook",
  CRON_SECRET: "cron_secret_123456789012345678901",
  OPERATIONS_MONITOR_SECRET: "monitor_secret_123456789012345678",
  INTEGRATION_ENCRYPTION_KEY: "integration_key_12345678901234567",
  LEGAL_COUNSEL_APPROVAL_REFERENCE: "HACCORA-LEGAL-2026-01",
  LEGAL_COUNSEL_APPROVED_AT: "2026-08-15",
  LEGAL_ICO_FEE_STATUS_CONFIRMED: "true",
};

function evaluate(overrides: Record<string, string> = {}) {
  const environment = { ...productionEnvironment, ...overrides };
  return evaluateProviderConfiguration((name) => environment[name]);
}

function configured(key: string, overrides: Record<string, string> = {}) {
  return evaluate(overrides).find((item) => item.key === key)?.configured;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("production-shaped provider configuration passes every shape check", () => {
  const results = evaluate();
  assert(results.length === 9, "all provider groups must be reported");
  assert(
    results.every((item) => item.configured),
    "all valid groups must pass",
  );

  const responseShape = JSON.stringify(results);
  for (
    const secret of [
      productionEnvironment.PAYMENTS_WEBHOOK_URL,
      productionEnvironment.RESEND_API_KEY,
      productionEnvironment.CRON_SECRET,
    ]
  ) {
    assert(
      !responseShape.includes(secret),
      "provider values must never be returned",
    );
  }
});

Deno.test("provider groups fail closed on unsafe production shapes", () => {
  const cases: Array<[string, Record<string, string>]> = [
    ["application", { PUBLIC_APP_URL: "http://app.haccora.co.uk" }],
    ["application", { ALLOWED_ORIGINS: "https://haccora.co.uk" }],
    ["email", { RESEND_API_KEY: "replace_me" }],
    ["email", { NOTIFICATION_FROM_EMAIL: "not-an-email" }],
    ["push", { WEB_PUSH_GATEWAY_TOKEN: "too-short" }],
    ["malware", { VIRUSTOTAL_API_KEY: "" }],
    ["malware", { MALWARE_SCAN_URL: "https://app.haccora.co.uk/scan" }],
    ["billing", { PAYMENTS_RUNTIME_PROVIDER: "supabase" }],
    ["billing", { PAYMENTS_ENVIRONMENT: "sandbox" }],
    ["billing", {
      PAYMENTS_WEBHOOK_URL: "https://billing.example.test/webhook",
    }],
    ["schedulers", { CRON_SECRET: "too-short" }],
    ["monitoring", { OPERATIONS_MONITOR_SECRET: "too-short" }],
    ["integrations", { INTEGRATION_ENCRYPTION_KEY: "too-short" }],
    ["legal", { LEGAL_COUNSEL_APPROVED_AT: "2026-02-31" }],
    ["legal", { LEGAL_ICO_FEE_STATUS_CONFIRMED: "false" }],
  ];

  for (const [key, overrides] of cases) {
    assert(
      configured(key, overrides) === false,
      `${key} must reject ${JSON.stringify(overrides)}`,
    );
  }
});

Deno.test("live schema probes distinguish missing objects and redact provider errors", async () => {
  const { evaluateSchemaReadiness, schemaRequirements } = await import(
    "./schema-readiness.ts"
  );
  const complete = await evaluateSchemaReadiness(() => Promise.resolve(true));
  assert(complete.ready, "all required shapes must be accessible");
  assert(
    complete.totalCount === schemaRequirements.length,
    "all structural requirements are checked",
  );
  const incomplete = await evaluateSchemaReadiness((table) => {
    if (table === "franchise_links") {
      return Promise.reject(new Error("private provider details"));
    }
    return Promise.resolve(table !== "stock_movements");
  });
  assert(!incomplete.ready, "missing or failed probes must fail closed");
  assert(
    incomplete.availableCount === incomplete.totalCount - 2,
    "failed probes are reported individually",
  );
  assert(
    !JSON.stringify(incomplete).includes("private provider details"),
    "provider details must not leave the server",
  );
});

Deno.test("Adyen acceptance is test-only, verifies a real link shape and expires it", async () => {
  const { checkAdyenTestPlatform, exerciseAdyenTestPaymentLink } = await import(
    "./adyen-test-platform.ts"
  );
  const environment: Record<string, string> = {
    ADYEN_TEST_PLATFORM_API_KEY: "test-platform-key-for-fixture",
    ADYEN_TEST_CHECKOUT_API_KEY: "test-checkout-key-for-fixture",
    ADYEN_TEST_BALANCE_PLATFORM_ID: "BP0001",
    ADYEN_TEST_MERCHANT_ACCOUNT: "TestMerchant",
    ADYEN_TEST_CONFIRM: "HACCORA_ADYEN_TEST_ONLY",
  };
  const env = (name: string) => environment[name];
  const calls: string[] = [];
  let created: Record<string, unknown> = {};
  const request: typeof fetch = (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push(method + " " + url);
    assert(url.includes("-test.adyen.com/"), "only test hosts allowed");
    if (url.includes("/balancePlatforms/")) {
      return Promise.resolve(
        Response.json({ id: "BP0001", status: "Active" }),
      );
    }
    if (method === "POST") {
      created = JSON.parse(String(init?.body));
      assert(
        new Headers(init?.headers).has("idempotency-key"),
        "creation is idempotent",
      );
      return Promise.resolve(
        Response.json({ id: "PL123", url: "https://test.adyen.link/PL123" }),
      );
    }
    if (method === "PATCH") {
      return Promise.resolve(Response.json({ id: "PL123", status: "expired" }));
    }
    return Promise.resolve(
      Response.json({ ...created, id: "PL123", status: "active" }),
    );
  };
  assert(
    (await checkAdyenTestPlatform(() => undefined, request)).status ===
      "not_configured",
    "missing configuration blocks requests",
  );
  assert(calls.length === 0, "missing configuration made a request");
  const result = await exerciseAdyenTestPaymentLink(env, request);
  assert(result.paymentLinkExpired, "cleanup was confirmed");
  assert(!result.fundsCollected, "no payment was submitted");
  assert(
    Number(calls.length) === 4,
    "all four test API operations are required",
  );
  assert(
    !JSON.stringify(result).includes("PL123"),
    "provider identifiers are redacted",
  );
});
