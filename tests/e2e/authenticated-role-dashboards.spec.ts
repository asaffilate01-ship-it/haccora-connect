import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const enabled = process.env.HACCORA_AUTHENTICATED_E2E === "true";
const password = process.env.ROLE_ACCEPTANCE_PASSWORD ?? "";

const accounts = [
  {
    name: "platform owner",
    emailKey: "ROLE_ACCEPTANCE_PLATFORM_OWNER_EMAIL",
    path: "/platform",
    heading: /Platform owner dashboard/i,
    roleLabel: /platform owner/i,
    organization: null,
    forbiddenPath: "/app",
    forbiddenRedirect: /\/platform$/,
  },
  {
    name: "platform support",
    emailKey: "ROLE_ACCEPTANCE_PLATFORM_SUPPORT_EMAIL",
    path: "/platform",
    heading: /Support operations dashboard/i,
    roleLabel: /platform support/i,
    organization: null,
    forbiddenPath: "/app",
    forbiddenRedirect: /\/platform$/,
  },
  {
    name: "platform auditor",
    emailKey: "ROLE_ACCEPTANCE_PLATFORM_AUDITOR_EMAIL",
    path: "/platform",
    heading: /Platform assurance dashboard/i,
    roleLabel: /platform auditor/i,
    organization: null,
    forbiddenPath: "/app",
    forbiddenRedirect: /\/platform$/,
  },
  {
    name: "tenant owner",
    emailKey: "ROLE_ACCEPTANCE_OWNER_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Owner \/ Executive/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: null,
    forbiddenRedirect: null,
  },
  {
    name: "manager",
    emailKey: "ROLE_ACCEPTANCE_MANAGER_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Location Manager/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/?$/,
  },
  {
    name: "chef",
    emailKey: "ROLE_ACCEPTANCE_CHEF_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Head Chef/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/?$/,
  },
  {
    name: "staff",
    emailKey: "ROLE_ACCEPTANCE_STAFF_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Team Member/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/?$/,
  },
  {
    name: "inspector",
    emailKey: "ROLE_ACCEPTANCE_INSPECTOR_EMAIL",
    path: "/app/inspection",
    heading: /Inspector Mode/i,
    roleLabel: /Inspector/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/inspection\/?$/,
  },
  {
    name: "isolation owner",
    emailKey: "ROLE_ACCEPTANCE_ISOLATION_OWNER_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Owner \/ Executive/i,
    organization: /Harbour Café/i,
    forbiddenPath: null,
    forbiddenRedirect: null,
  },
] as const;

async function signIn(page: Page, email: string, accountPassword: string) {
  const response = await page.goto("/login");
  expect(response?.status()).toBeLessThan(400);
  if (process.env.HACCORA_ENV === "production")
    expect(new URL(page.url()).origin).toBe("https://app.haccora.co.uk");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(accountPassword);
  await page.getByRole("button", { name: "Sign in to Haccora" }).click();
}

test.describe("authenticated production role dashboards", () => {
  // Isolated browser contexts: one failed login must not skip the other roles.
  test.describe.configure({ mode: "default" });
  test.skip(!enabled, "Protected role credentials are available only in the manual workflow.");

  test.beforeAll(() => {
    if (password.length < 16) {
      throw new Error("ROLE_ACCEPTANCE_PASSWORD must contain at least 16 characters.");
    }
    const seen = new Set<string>();
    for (const account of accounts) {
      const email = process.env[account.emailKey]?.trim().toLowerCase();
      if (!email) throw new Error(`Missing ${account.emailKey}.`);
      if (process.env.HACCORA_ENV === "production" && !/^[^@\s]+@example\.test$/.test(email))
        throw new Error(`Use a designated test identity for ${account.emailKey}.`);
      if (seen.has(email)) throw new Error(`Duplicate role identity for ${account.emailKey}.`);
      seen.add(email);
    }
  });

  for (const account of accounts) {
    test(`${account.name} receives the correct live dashboard and tenant scope`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const browserErrors: string[] = [];
      page.on("pageerror", (error) => browserErrors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") browserErrors.push(message.text());
      });

      const accountPassword =
        process.env[account.emailKey.replace(/_EMAIL$/, "_PASSWORD")] || password;
      expect(accountPassword.length).toBeGreaterThanOrEqual(12);
      await signIn(page, process.env[account.emailKey] as string, accountPassword);
      await expect(page).toHaveURL(new RegExp(`${account.path}/?$`), {
        timeout: 30_000,
      });
      await expect(page.getByRole("heading", { level: 1, name: account.heading })).toBeVisible({
        timeout: 30_000,
      });

      if (account.path === "/platform") {
        const navigation = page.getByRole("navigation", { name: "Platform dashboard sections" });
        await expect(navigation).toBeVisible();
        await expect(page.getByRole("button", { name: "Refresh", exact: true })).toBeEnabled();
        const support = account.name === "platform support";
        const auditor = account.name === "platform auditor";
        const metrics = page.getByRole("region", { name: "Commercial metrics" });
        await expect(metrics.getByText("MRR", { exact: true })).toHaveCount(support ? 0 : 1);
        await expect(navigation.getByRole("button", { name: "Service health" })).toHaveCount(
          support ? 0 : 1,
        );
        await expect(navigation.getByRole("button", { name: "Team & audit" })).toHaveCount(
          support ? 0 : 1,
        );
        await expect(navigation.getByRole("button", { name: "Sales & enquiries" })).toHaveCount(
          auditor ? 0 : 1,
        );
        const customers = navigation.getByRole("button", { name: "Customers", exact: true });
        await customers.click();
        await expect(customers).toHaveAttribute("aria-current", "page");
        await expect(page.getByRole("heading", { name: "Tenants & subscriptions" })).toBeVisible();
        await navigation.getByRole("button", { name: "Overview", exact: true }).click();
      } else {
        const accountMenu = page.getByRole("button", {
          name: new RegExp(`Account menu for .*, ${account.roleLabel.source},`),
        });
        await expect(accountMenu).toBeVisible();
        if (account.organization)
          await expect(accountMenu).toHaveAccessibleName(account.organization);
      }

      await expect(page.locator('[role="alert"]')).toHaveCount(0);
      const dimensions = await page.locator("html").evaluate((element) => ({
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      }));
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);

      const accessibility = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      // Retain rule IDs only; provider or tenant DOM content must not enter CI evidence.
      expect(accessibility.violations.map((violation) => violation.id)).toEqual([]);
      expect(browserErrors.length).toBe(0);

      if (account.path.startsWith("/app")) {
        await page.keyboard.press("Control+k");
        const palette = page.getByRole("dialog", { name: "Find a workspace tool" });
        await expect(palette).toBeVisible();
        const search = palette.getByLabel("Search workspace tools");
        await search.fill("AI evidence assistant");
        if (account.name === "staff" || account.name === "inspector") {
          await expect(palette.getByRole("option")).toHaveCount(0);
        } else {
          await expect(palette.getByRole("option")).toHaveCount(1);
        }
        await search.fill(account.name === "inspector" ? "inspection" : "today");
        await expect(palette.getByRole("option").first()).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(palette).not.toBeVisible();
      }

      // Read-only operational journeys. Enabled capture controls confirm that evidence
      // finished loading; no entry, order, export, model run or subscription is submitted.
      if (account.path.startsWith("/app")) {
        const openModule = async (path: string, heading: string) => {
          await test.step(`Read ${path}`, async () => {
            const response = await page.goto(path);
            expect(response?.status()).toBeLessThan(400);
            await expect(page).toHaveURL(new RegExp(`${path}/?import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const enabled = process.env.HACCORA_AUTHENTICATED_E2E === "true";
const password = process.env.ROLE_ACCEPTANCE_PASSWORD ?? "";

const accounts = [
  {
    name: "platform owner",
    emailKey: "ROLE_ACCEPTANCE_PLATFORM_OWNER_EMAIL",
    path: "/platform",
    heading: /Platform owner dashboard/i,
    roleLabel: /platform owner/i,
    organization: null,
    forbiddenPath: "/app",
    forbiddenRedirect: /\/platform$/,
  },
  {
    name: "platform support",
    emailKey: "ROLE_ACCEPTANCE_PLATFORM_SUPPORT_EMAIL",
    path: "/platform",
    heading: /Support operations dashboard/i,
    roleLabel: /platform support/i,
    organization: null,
    forbiddenPath: "/app",
    forbiddenRedirect: /\/platform$/,
  },
  {
    name: "platform auditor",
    emailKey: "ROLE_ACCEPTANCE_PLATFORM_AUDITOR_EMAIL",
    path: "/platform",
    heading: /Platform assurance dashboard/i,
    roleLabel: /platform auditor/i,
    organization: null,
    forbiddenPath: "/app",
    forbiddenRedirect: /\/platform$/,
  },
  {
    name: "tenant owner",
    emailKey: "ROLE_ACCEPTANCE_OWNER_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Owner \/ Executive/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: null,
    forbiddenRedirect: null,
  },
  {
    name: "manager",
    emailKey: "ROLE_ACCEPTANCE_MANAGER_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Location Manager/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/?$/,
  },
  {
    name: "chef",
    emailKey: "ROLE_ACCEPTANCE_CHEF_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Head Chef/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/?$/,
  },
  {
    name: "staff",
    emailKey: "ROLE_ACCEPTANCE_STAFF_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Team Member/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/?$/,
  },
  {
    name: "inspector",
    emailKey: "ROLE_ACCEPTANCE_INSPECTOR_EMAIL",
    path: "/app/inspection",
    heading: /Inspector Mode/i,
    roleLabel: /Inspector/i,
    organization: /Riverside Kitchen/i,
    forbiddenPath: "/app/billing",
    forbiddenRedirect: /\/app\/inspection\/?$/,
  },
  {
    name: "isolation owner",
    emailKey: "ROLE_ACCEPTANCE_ISOLATION_OWNER_EMAIL",
    path: "/app",
    heading: /Welcome,/i,
    roleLabel: /Owner \/ Executive/i,
    organization: /Harbour Café/i,
    forbiddenPath: null,
    forbiddenRedirect: null,
  },
] as const;

async function signIn(page: Page, email: string, accountPassword: string) {
  const response = await page.goto("/login");
  expect(response?.status()).toBeLessThan(400);
  if (process.env.HACCORA_ENV === "production")
    expect(new URL(page.url()).origin).toBe("https://app.haccora.co.uk");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(accountPassword);
  await page.getByRole("button", { name: "Sign in to Haccora" }).click();
}

test.describe("authenticated production role dashboards", () => {
  // Isolated browser contexts: one failed login must not skip the other roles.
  test.describe.configure({ mode: "default" });
  test.skip(!enabled, "Protected role credentials are available only in the manual workflow.");

  test.beforeAll(() => {
    if (password.length < 16) {
      throw new Error("ROLE_ACCEPTANCE_PASSWORD must contain at least 16 characters.");
    }
    const seen = new Set<string>();
    for (const account of accounts) {
      const email = process.env[account.emailKey]?.trim().toLowerCase();
      if (!email) throw new Error(`Missing ${account.emailKey}.`);
      if (process.env.HACCORA_ENV === "production" && !/^[^@\s]+@example\.test$/.test(email))
        throw new Error(`Use a designated test identity for ${account.emailKey}.`);
      if (seen.has(email)) throw new Error(`Duplicate role identity for ${account.emailKey}.`);
      seen.add(email);
    }
  });

  for (const account of accounts) {
    test(`${account.name} receives the correct live dashboard and tenant scope`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const browserErrors: string[] = [];
      page.on("pageerror", (error) => browserErrors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") browserErrors.push(message.text());
      });

      const accountPassword =
        process.env[account.emailKey.replace(/_EMAIL$/, "_PASSWORD")] || password;
      expect(accountPassword.length).toBeGreaterThanOrEqual(12);
      await signIn(page, process.env[account.emailKey] as string, accountPassword);
      await expect(page).toHaveURL(new RegExp(`${account.path}/?$`), {
        timeout: 30_000,
      });
      await expect(page.getByRole("heading", { level: 1, name: account.heading })).toBeVisible({
        timeout: 30_000,
      });

      if (account.path === "/platform") {
        const navigation = page.getByRole("navigation", { name: "Platform dashboard sections" });
        await expect(navigation).toBeVisible();
        await expect(page.getByRole("button", { name: "Refresh", exact: true })).toBeEnabled();
        const support = account.name === "platform support";
        const auditor = account.name === "platform auditor";
        const metrics = page.getByRole("region", { name: "Commercial metrics" });
        await expect(metrics.getByText("MRR", { exact: true })).toHaveCount(support ? 0 : 1);
        await expect(navigation.getByRole("button", { name: "Service health" })).toHaveCount(
          support ? 0 : 1,
        );
        await expect(navigation.getByRole("button", { name: "Team & audit" })).toHaveCount(
          support ? 0 : 1,
        );
        await expect(navigation.getByRole("button", { name: "Sales & enquiries" })).toHaveCount(
          auditor ? 0 : 1,
        );
        const customers = navigation.getByRole("button", { name: "Customers", exact: true });
        await customers.click();
        await expect(customers).toHaveAttribute("aria-current", "page");
        await expect(page.getByRole("heading", { name: "Tenants & subscriptions" })).toBeVisible();
        await navigation.getByRole("button", { name: "Overview", exact: true }).click();
      } else {
        const accountMenu = page.getByRole("button", {
          name: new RegExp(`Account menu for .*, ${account.roleLabel.source},`),
        });
        await expect(accountMenu).toBeVisible();
        if (account.organization)
          await expect(accountMenu).toHaveAccessibleName(account.organization);
      }

      await expect(page.locator('[role="alert"]')).toHaveCount(0);
      const dimensions = await page.locator("html").evaluate((element) => ({
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      }));
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);

      const accessibility = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(accessibility.violations).toEqual([]);
      expect(browserErrors.length).toBe(0);

      if (account.path.startsWith("/app")) {
        await page.keyboard.press("Control+k");
        const palette = page.getByRole("dialog", { name: "Find a workspace tool" });
        await expect(palette).toBeVisible();
        const search = palette.getByLabel("Search workspace tools");
        await search.fill("AI evidence assistant");
        if (account.name === "staff" || account.name === "inspector") {
          await expect(palette.getByRole("option")).toHaveCount(0);
        } else {
          await expect(palette.getByRole("option")).toHaveCount(1);
        }
        await search.fill(account.name === "inspector" ? "inspection" : "today");
        await expect(palette.getByRole("option").first()).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(palette).not.toBeVisible();
      }

));
            await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
            if (account.organization) {
              await expect(
                page.getByRole("button", {
                  name: new RegExp(`Account menu for .*, ${account.roleLabel.source},`),
                }),
              ).toHaveAccessibleName(account.organization);
            }
            await expect(page.locator("#main-content")).toBeVisible();
            const layout = await page.locator("html").evaluate((element) => ({
              clientWidth: element.clientWidth,
              scrollWidth: element.scrollWidth,
            }));
            expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
          });
        };
        await openModule("/app/temperature", "Temperatures");
        await expect(page.getByText(/Showing \d+ of \d+ visible readings/)).toBeVisible();
        await expect(page.locator('#main-content [role="alert"]')).toHaveCount(0);
        if (account.name === "inspector") {
          await expect(page.getByText("Read-only evidence", { exact: true })).toBeVisible();
          await expect(page.getByLabel("Temperature reading in Celsius")).toHaveCount(0);
          await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
        } else {
          await expect(page.getByLabel("Temperature reading in Celsius")).toBeVisible();
          await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
          await openModule("/app/waste", "Waste & food-cost review");
          await expect(page.getByRole("region", { name: "Waste analysis" })).toBeVisible();
          await expect(page.getByRole("button", { name: "Record waste" })).toBeEnabled();
          if (account.name !== "staff") {
            await openModule("/app/stock", "Stock & stocktake");
            await expect(page.getByRole("button", { name: "Add item" })).toBeEnabled();
            await openModule("/app/goodsin", "Goods-in inspection");
            await expect(page.getByRole("button", { name: "Log delivery" })).toBeEnabled();
          }
          await expect(page.locator('#main-content [role="alert"]')).toHaveCount(0);
        }
      }

      if (account.name === "staff" || account.name === "inspector") {
        for (const denied of ["/app/stock", "/app/ai-assistant"]) {
          await page.goto(denied);
          await expect(page).toHaveURL(
            account.name === "inspector" ? /\/app\/inspection\/?$/ : /\/app\/?$/,
          );
        }
      }

      if (account.forbiddenPath && account.forbiddenRedirect) {
        await page.goto(account.forbiddenPath);
        await expect(page).toHaveURL(account.forbiddenRedirect, { timeout: 30_000 });
      } else if (account.path === "/app") {
        await page.goto("/app/billing");
        await expect(page).toHaveURL(/\/app\/billing$/);
        await expect(page.getByRole("heading", { level: 1, name: "Plan & billing" })).toBeVisible();
      }
      expect(browserErrors.length).toBe(0);
    });
  }
});
