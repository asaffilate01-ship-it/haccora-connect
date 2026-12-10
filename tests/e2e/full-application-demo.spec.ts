import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import scenarios from "../../shared/uk-demo-scenarios.json" with { type: "json" };

const origin = "https://demo.haccora.co.uk";
const enabled = process.env.HACCORA_FULL_DEMO_E2E === "true";
const code = process.env.DEMO_TRAINING_CODE ?? "";
const operatorPassword = process.env.DEMO_PASSWORD ?? "";
const roles = ["owner", "manager", "chef", "staff", "inspector"] as const;
const businesses = scenarios.filter(
  (scenario) => scenario.id !== "new-business" || process.env.DEMO_TRAINING_CUSTOM === "true",
);

async function chooseRole(page: Page, identity: string, password?: string) {
  await expect(page.locator("#demo-role")).toBeEnabled();
  await page.locator("#demo-role").selectOption(identity);
  if (password !== undefined) {
    await page.locator('input[type="password"]').fill(password);
  }
  await page.getByRole("button", { name: "Sign in to Haccora" }).click();
}

test.describe("real isolated Haccora application demonstration", () => {
  test.skip(!enabled, "Protected hosted training credentials are required.");
  test.describe.configure({ mode: "default" });
  test.beforeEach(async ({ page, request }) => {
    const release = process.env.EXPECTED_RELEASE_SHA ?? "";
    const trainingUrl = process.env.TRAINING_SUPABASE_URL ?? "";
    const productionRef = process.env.PRODUCTION_SUPABASE_PROJECT_REF ?? "";
    const project = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(trainingUrl);
    if (
      !project ||
      !/^[a-z0-9]{20}$/.test(productionRef) ||
      project[1] === productionRef ||
      !/^[a-f0-9]{40}$/.test(release) ||
      code.length < 16 ||
      operatorPassword.length < 16 ||
      code === operatorPassword
    ) {
      throw new Error("Protected isolated demo acceptance configuration is incomplete.");
    }
    for (const path of ["/demo", "/training"]) {
      const entry = await request.get("https://haccora.co.uk" + path, { maxRedirects: 0 });
      expect(entry.status()).toBe(302);
      expect(entry.headers().location).toBe(origin + "/login");
      expect(entry.headers()["x-haccora-release"]).toBe(release);
      expect(entry.headers()["cache-control"]).toContain("no-store");
      expect(entry.headers()["referrer-policy"]).toBe("no-referrer");
    }
    const health = await request.get(origin + "/health.json", { maxRedirects: 0 });
    expect(health.ok()).toBeTruthy();
    expect(health.headers()["x-haccora-release"]).toBe(release);
    const login = await request.get(origin + "/login", { maxRedirects: 0 });
    expect(login.status()).toBe(200);
    expect(login.headers()["x-haccora-release"]).toBe(release);
    expect(login.headers()["cache-control"]).toContain("no-store");
    expect(login.headers()["referrer-policy"]).toBe("no-referrer");
    const csp = login.headers()["content-security-policy"] ?? "";
    const connect = csp.split(";").find((value) => value.trim().startsWith("connect-src "));
    const sources = connect?.trim().split(/\s+/).slice(1) ?? [];
    expect(sources).toContain("'self'");
    expect(sources).toContain(trainingUrl);
    expect(
      sources.every(
        (source) =>
          source === "'self'" ||
          source === trainingUrl ||
          source === trainingUrl.replace("https:", "wss:"),
      ),
    ).toBeTruthy();
    expect(csp).not.toContain(productionRef);
    const response = await page.goto(origin + "/login");
    expect(response?.ok()).toBeTruthy();
    expect(new URL(page.url()).origin).toBe(origin);
    expect(response?.headers()["x-haccora-release"]).toBe(release);
    await expect(page.getByText("Explore the real Haccora workspace.")).toBeVisible();
    await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  });

  for (const business of businesses) {
    for (const role of roles) {
      test(
        business.id + " / " + role + " uses the real dashboard and records",
        async ({ page }) => {
          test.setTimeout(120000);
          await chooseRole(page, business.id + ":" + role, code);
          await expect(page).toHaveURL(
            role === "inspector" ? /\/app\/inspection\/?$/ : /\/app\/?$/,
            { timeout: 30000 },
          );
          await expect(page.getByText("Training mode", { exact: true })).toBeVisible();
          await expect(page.locator("#main-content")).toBeVisible();
          await expect(page.getByRole("button", { name: /Account menu for/ })).toBeVisible();
          const response = await page.goto(origin + "/app/temperature");
          expect(response?.ok()).toBeTruthy();
          await expect(
            page.getByRole("heading", { name: "Temperatures", exact: true }),
          ).toBeVisible();
          await expect(page.getByText(/Showing \d+ of \d+ visible readings/)).toBeVisible();
          if (role === "inspector") {
            await expect(page.getByText("Read-only evidence", { exact: true })).toBeVisible();
            await expect(page.getByLabel("Temperature reading in Celsius")).toHaveCount(0);
          } else {
            await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
          }
          const dimensions = await page.locator("html").evaluate((element) => ({
            client: element.clientWidth,
            scroll: element.scrollWidth,
          }));
          expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);
        },
      );
    }
  }

  for (const [role, heading] of [
    ["platform_owner", "Platform owner dashboard"],
    ["platform_support", "Support operations dashboard"],
    ["platform_auditor", "Platform assurance dashboard"],
  ] as const) {
    test(role + " opens the actual isolated platform dashboard", async ({ page }) => {
      await chooseRole(page, role, operatorPassword);
      await expect(page).toHaveURL(/\/platform\/?$/, { timeout: 30000 });
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Platform dashboard sections" }),
      ).toBeVisible();
      await page.goto(origin + "/app");
      await expect(page).toHaveURL(/\/platform\/?$/);
    });
  }

  for (const role of roles) {
    test("real workspace route inventory: " + role, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium", "Full route sweep runs on desktop.");
      test.setTimeout(300000);
      await chooseRole(page, "dark-kitchen:" + role, code);
      await expect(page.getByText("Training mode", { exact: true })).toBeVisible();
      const nav = page.getByRole("navigation", { name: "Practice modules" });
      await page.getByText(/Explore your \d+ real workspace tools/).click();
      await expect(nav).toBeVisible();
      const routes = await nav
        .locator("[data-demo-route]")
        .evaluateAll((elements) =>
          elements.map((element) => element.getAttribute("data-demo-route") ?? ""),
        );
      expect(routes.length).toBeGreaterThan(10);
      expect(new Set(routes).size).toBe(routes.length);
      expect(routes.every((route) => /^\/app(?:\/|$)/.test(route))).toBeTruthy();
      if (role !== "owner") expect(routes).not.toContain("/app/billing");
      if (role === "inspector") expect(routes).not.toContain("/app/quick-log");

      for (const route of routes) {
        const response = await page.goto(origin + route);
        expect(response?.ok(), route).toBeTruthy();
        await expect(page.getByText("Training mode", { exact: true })).toBeVisible();
        await expect(page.locator("#main-content")).toBeVisible();
        await expect(page).toHaveURL(origin + route);
        const main = page.locator("#main-content");
        await expect(main).not.toContainText("This tool is not available to your role");
        await expect(main).not.toContainText("Something went wrong");
        expect(
          await main.locator("h1, h2, [role=heading]").count(),
          route + " should render an application heading",
        ).toBeGreaterThan(0);
      }
    });
  }

  test("one private tenant code switches real role accounts and persists a real demo record", async ({
    page,
  }) => {
    test.setTimeout(120000);
    await chooseRole(page, "dark-kitchen:staff", code);
    await expect(page).toHaveURL(/\/app\/?$/, { timeout: 30000 });
    await page.getByRole("button", { name: "Switch demo role or business" }).click();
    await expect(page).toHaveURL(/\/login\/?$/);
    await chooseRole(page, "dark-kitchen:manager");
    await expect(page).toHaveURL(/\/app\/?$/, { timeout: 30000 });
    await expect(
      page.getByRole("button", { name: /Account menu for .*Location Manager/ }),
    ).toBeVisible();
    await page.goto(origin + "/app/temperature");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    const marker = "Training acceptance " + randomUUID();
    await page.getByLabel("Food, batch or equipment identifier").fill(marker);
    await page.getByLabel("Temperature reading in Celsius").fill("3.2");
    await page.getByLabel("Evidence note").fill("Fictional training acceptance record.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(marker, { exact: false })).toBeVisible();
    await page.reload();
    await expect(page.getByText(marker, { exact: false })).toBeVisible();
  });
});
