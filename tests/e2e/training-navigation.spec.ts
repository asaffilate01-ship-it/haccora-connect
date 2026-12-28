import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import ts from "typescript";

const scenarios = await readFile("shared/uk-demo-scenarios.json", "utf8");
const source = (await readFile("src/lib/training-sandbox-model.ts", "utf8")).replace(
  'import scenarios from "../../shared/uk-demo-scenarios.json";',
  "const scenarios = " + scenarios + ";",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const model: typeof import("../../src/lib/training-sandbox-model") = await import(
  "data:text/javascript;base64," + Buffer.from(compiled).toString("base64")
);

test("training shortcuts navigate scoped tools without leaving the practice session", async ({
  page,
}) => {
  const origin = "https://haccora.co.uk";
  const assets = new Map([
    ["/practice", ["training-sandbox.html", "text/html"]],
    ["/demo", ["training-sandbox.html", "text/html"]],
    ["/training-sandbox.js", ["training-sandbox.js", "text/javascript"]],
    ["/training-sandbox.css", ["training-sandbox.css", "text/css"]],
  ]);
  let state = model.initialSandboxState();
  let revision = 0;
  let signedIn = false;
  await page.route(origin + "/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const asset = assets.get(path);
    if (asset) {
      await route.fulfill({
        contentType: asset[1],
        body: await readFile("src/lib/" + asset[0], "utf8"),
      });
      return;
    }
    if (path !== "/api/training-sandbox") {
      await route.fulfill({ status: 404, body: "" });
      return;
    }
    const input = route.request().postDataJSON();
    if (input.action === "login" && input.code === "local-test-code-only") {
      signedIn = true;
    } else if (!signedIn) {
      await route.fulfill({ status: 401, json: { error: "Enter the demo access code" } });
      return;
    } else if (input.action !== "load") {
      const next = model.applySandboxAction(state, input);
      if (!next || input.revision !== revision) {
        await route.fulfill({ status: 400, json: { error: "Invalid practice action" } });
        return;
      }
      state = next;
      revision++;
    }
    await route.fulfill({ json: { snapshot: { ...model.sandboxSnapshot(state), revision } } });
  });

  await page.goto(origin + "/practice");
  const nav = page.getByRole("navigation", { name: "Training workspace shortcuts" });
  await expect(nav).toBeHidden();
  await page.getByLabel("Training access code").fill("local-test-code-only");
  await page.getByRole("button", { name: "Open practice workspace" }).click();
  await expect(nav).toBeVisible();
  await nav.getByRole("button", { name: "Scan QR", exact: true }).click();
  await expect(page.locator("#asset-workspace")).toBeVisible();
  await nav.getByRole("button", { name: "Reports" }).click();
  await expect(page.locator("#asset-workspace")).toBeHidden();
  await expect(page.locator("#audit-panel")).toBeVisible();
  await nav.getByRole("button", { name: "Lessons" }).click();
  await expect(page.locator("#audit-panel")).toBeHidden();
  await expect(page.locator("#training-lessons")).toBeFocused();
  await nav.getByRole("button", { name: "Overview" }).click();
  await expect(page.locator("#training-overview")).toBeFocused();
  await page.locator("#role").selectOption("platform_support");
  await expect(page.locator("#scope")).toContainText("platform support");
  await expect(nav.getByRole("button", { name: "Scan QR", exact: true })).toBeHidden();
  // Use only the in-memory fixture. Verify rendered navigation against explicit role limits.
  for (const role of model.sandboxRoles) {
    await page.locator("#role").selectOption(role);
    await expect(page.locator("#scope")).toContainText(role.replaceAll("_", " "));
    const expected = model.visibleSandboxModules(role);
    const buttons = page.locator("#modules button");
    await expect(buttons).toHaveCount(expected.length);
    await expect(buttons).toHaveText(expected.map((m) => m.title));
    await expect(page.locator("#readonly")).toHaveJSProperty(
      "hidden",
      !["inspector", "platform_auditor"].includes(role),
    );
    await expect(
      page.locator("#modules").getByRole("button", { name: "Subscription", exact: true }),
    ).toHaveCount(["owner", "platform_owner", "platform_auditor"].includes(role) ? 1 : 0);
  }
  await page.locator("#role").selectOption("platform_support");
  await expect(page.locator("#scope")).toContainText("platform support");
  const dimensions = await page.locator("html").evaluate((element) => ({
    client: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);

  await page.goto(origin + "/demo");
  await expect(page.locator("#workspace-brand")).toContainText("Interactive demo");
  await expect(page.locator("#scope")).toContainText("platform support");
  await expect(page.getByText(/Fictional training mode/)).toBeVisible();
});
