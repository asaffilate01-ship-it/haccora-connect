type EnvironmentReader = (name: string) => string | undefined;
type TestStatus = "not_configured" | "unavailable" | "test_connected";

const platformBase = "https://balanceplatform-api-test.adyen.com/bcl/v2";
const checkoutBase = "https://checkout-test.adyen.com/v72";

function credential(value: string | undefined) {
  return typeof value === "string" && value.length >= 20 &&
    !/replace|placeholder|your[_-]/i.test(value);
}

function account(value: string | undefined): value is string {
  return typeof value === "string" &&
    /^[A-Za-z0-9_-]{3,128}$/.test(value) &&
    !/replace|placeholder|your[_-]/i.test(value);
}

async function providerJson(
  request: typeof fetch,
  url: string,
  apiKey: string,
  method = "GET",
  body?: Record<string, unknown>,
  idempotencyKey?: string,
): Promise<Record<string, unknown>> {
  const headers = new Headers({
    "x-api-key": apiKey,
    accept: "application/json",
  });
  if (body) headers.set("content-type", "application/json");
  if (idempotencyKey) headers.set("idempotency-key", idempotencyKey);
  const response = await request(url, {
    method,
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error("Adyen test API request failed");
  const result = await response.json();
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new Error("Unexpected Adyen test API response");
  }
  return result;
}

export async function checkAdyenTestPlatform(
  env: EnvironmentReader,
  request: typeof fetch = fetch,
): Promise<{ status: TestStatus; environment: "test" }> {
  const key = env("ADYEN_TEST_PLATFORM_API_KEY");
  const id = env("ADYEN_TEST_BALANCE_PLATFORM_ID");
  if (!credential(key) || !account(id)) {
    return { status: "not_configured", environment: "test" };
  }
  try {
    const result = await providerJson(
      request,
      platformBase + "/balancePlatforms/" + encodeURIComponent(id),
      key!,
    );
    return {
      status: result.id === id && result.status === "Active"
        ? "test_connected"
        : "unavailable",
      environment: "test",
    };
  } catch {
    return { status: "unavailable", environment: "test" };
  }
}

export async function exerciseAdyenTestPaymentLink(
  env: EnvironmentReader,
  request: typeof fetch = fetch,
) {
  if (env("ADYEN_TEST_CONFIRM") !== "HACCORA_ADYEN_TEST_ONLY") {
    throw new Error("Explicit Adyen test-only confirmation required");
  }
  const platform = await checkAdyenTestPlatform(env, request);
  if (platform.status !== "test_connected") {
    throw new Error("Adyen test balance platform not verified");
  }
  const key = env("ADYEN_TEST_CHECKOUT_API_KEY");
  const merchant = env("ADYEN_TEST_MERCHANT_ACCOUNT");
  if (!credential(key) || !account(merchant)) {
    throw new Error("Adyen test checkout configuration missing");
  }
  const reference = "HACCORA-TEST-" + crypto.randomUUID();
  let id: string | null = null;
  let verified = false;
  try {
    const link = await providerJson(
      request,
      checkoutBase + "/paymentLinks",
      key!,
      "POST",
      {
        reference,
        merchantAccount: merchant,
        amount: { currency: "GBP", value: 100 },
        countryCode: "GB",
        shopperLocale: "en-GB",
        description: "Haccora test checkout acceptance - no real payment",
        reusable: false,
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      },
      reference,
    );
    if (
      typeof link.id !== "string" || !/^PL[A-Za-z0-9]+$/.test(link.id)
    ) throw new Error("Invalid Adyen test payment link");
    id = link.id;
    const hosted = new URL(String(link.url));
    if (
      hosted.origin !== "https://test.adyen.link" ||
      hosted.pathname !== "/" + id || hosted.username || hosted.password
    ) throw new Error("Adyen test payment link origin mismatch");

    const details = await providerJson(
      request,
      checkoutBase + "/paymentLinks/" + id,
      key!,
    );
    const amount = details.amount as Record<string, unknown> | undefined;
    if (
      details.id !== id || details.reference !== reference ||
      details.merchantAccount !== merchant || details.status !== "active" ||
      amount?.currency !== "GBP" || amount.value !== 100
    ) throw new Error("Adyen test payment link could not be verified");
    verified = true;
  } catch {
    verified = false;
  }
  if (id) {
    const expired = await providerJson(
      request,
      checkoutBase + "/paymentLinks/" + id,
      key!,
      "PATCH",
      { status: "expired" },
    );
    if (expired.id !== id || expired.status !== "expired") {
      throw new Error("Adyen test payment link cleanup not confirmed");
    }
  }
  if (!verified) throw new Error("Adyen test link verification failed");
  return {
    environment: "test",
    platformConnected: true,
    paymentLinkCreated: true,
    paymentLinkReadBack: true,
    paymentLinkExpired: true,
    fundsCollected: false,
  };
}
