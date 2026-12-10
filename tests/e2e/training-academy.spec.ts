import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import ts from "typescript";
import { renderSVG } from "uqr";

const scenarios = await readFile("shared/uk-demo-scenarios.json", "utf8");
const modelSource = (await readFile("src/lib/training-sandbox-model.ts", "utf8")).replace(
  'import scenarios from "../../shared/uk-demo-scenarios.json";',
  "const scenarios = " + scenarios + ";",
);
const compiled = ts.transpileModule(modelSource, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const model: typeof import("../../src/lib/training-sandbox-model") = await import(
  "data:text/javascript;base64," + Buffer.from(compiled).toString("base64")
);
const { applySandboxAction, initialSandboxState, sandboxSnapshot } = model;

test("academy demonstrates linked food-safety workflows at every device size", async ({ page }) => {
  // Intercept the exact origin: no production requests, credentials or database writes.
  const origin = "https://haccora.co.uk";
  const assets = new Map([
    ["/practice", ["training-sandbox.html", "text/html"]],
    ["/training-sandbox.js", ["training-sandbox.js", "text/javascript"]],
    ["/training-sandbox.css", ["training-sandbox.css", "text/css"]],
  ]);
  let state = initialSandboxState();
  let signedIn = false;
  let revision = 0;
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
      const next = applySandboxAction(state, input);
      if (!next || input.revision !== revision) {
        await route.fulfill({ status: 400, json: { error: "Invalid practice action" } });
        return;
      }
      state = next;
      revision++;
    }
    await route.fulfill({ json: { snapshot: { ...sandboxSnapshot(state), revision } } });
  });

  await page.goto(origin + "/practice?lesson=temperature");
  await page.getByLabel("Training access code").fill("local-test-code-only");
  await page.getByRole("button", { name: "Open practice workspace" }).click();
  await expect(page.locator("#module-title")).toHaveText("Temperatures");
  await page.getByRole("button", { name: "Watch walkthrough" }).click();
  await expect(page.locator("#walk-count")).toHaveText("Step 1 of 3");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator("#walk-count")).toHaveText("Step 2 of 3");
  await page.getByRole("button", { name: "Load sample into practice form" }).click();
  await expect(page.locator("#temperature")).toHaveValue("8");
  await page.locator("#title").fill("Test fridge exception");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Test fridge exception · review");
  await expect(page.locator("#progress-count")).toHaveText(/1 \/ /);

  await page.locator("#role").selectOption("manager");
  await expect(page.locator("#scope")).toContainText("manager");
  await page.getByRole("button", { name: "Corrective actions", exact: true }).click();
  await expect(page.locator("#open-cases")).toContainText("Test fridge exception");
  const source = state.records.find((record) => record.title === "Test fridge exception")!;
  await page.locator("#case-id").selectOption(source.id);
  await page.locator("#resolution-note").fill("Investigated and rechecked the fictional fridge.");
  await page.getByRole("button", { name: "Save linked resolution" }).click();
  await expect(page.locator("#records")).toContainText("Resolved: Test fridge exception");
  await expect(page.locator("#open-cases")).not.toContainText("Test fridge exception");

  await page.getByRole("button", { name: "Goods in", exact: true }).click();
  await page.locator("#title").fill("Training delivery");
  await page.locator("#batch").fill("TRAIN-001");
  await page.locator("#quantity").fill("12");
  await page.locator("#note").fill("Accepted fictional delivery");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Training delivery · recorded");
  await page.getByRole("button", { name: "Stock", exact: true }).click();
  await expect(page.locator("#records")).toContainText("Received: Training delivery");
  await expect(page.locator("#records")).toContainText("TRAIN-001");

  await page.getByRole("button", { name: "Batch traceability", exact: true }).click();
  const delivery = state.records.find((record) => record.title === "Training delivery")!;
  await page.locator("#trace-source").selectOption(delivery.id);
  await page.locator("#note").fill("Matched the fictional delivery and stock receipt.");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Traced: Training delivery");
  await page.getByRole("button", { name: "Mock recalls", exact: true }).click();
  await page.locator("#trace-source").selectOption(delivery.id);
  await page.locator("#note").fill("Fictional batch isolated and manager review requested.");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Mock recall: Training delivery · review");
  await page.getByRole("button", { name: /Corrective actions/ }).click();
  await expect(page.locator("#open-cases")).toContainText("Mock recall: Training delivery");
  const recall = state.records.find((record) => record.module === "recalls")!;
  await page.locator("#case-id").selectOption(recall.id);
  await page.locator("#resolution-note").fill("Fictional recall follow-up reviewed.");
  await page.getByRole("button", { name: "Save linked resolution" }).click();
  await expect(page.locator("#records")).toContainText("Resolved: Mock recall: Training delivery");
  await page.locator("#role").selectOption("inspector");
  await expect(page.locator("#scope")).toContainText("inspector");
  await page.getByRole("button", { name: "Mock recalls", exact: true }).click();
  await expect(page.locator("#record-form")).toBeHidden();
  await expect(page.locator("#records")).toContainText("Mock recall: Training delivery");

  await page.locator("#role").selectOption("inspector");
  await expect(page.locator("#scope")).toContainText("inspector");
  await page.getByRole("button", { name: "Temperatures", exact: true }).click();
  await expect(page.locator("#record-form")).toBeHidden();
  await page.getByRole("button", { name: "Review this evidence" }).first().click();
  await expect(page.locator("#progress-count")).toHaveText(/1 \/ /);
  const layout = await page.locator("html").evaluate((element) => ({
    client: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(layout.scroll).toBeLessThanOrEqual(layout.client + 1);

  await page.locator("#role").selectOption("staff");
  await expect(page.locator("#scope")).toContainText("staff");
  await page.getByRole("button", { name: "Daily checks", exact: true }).click();
  await page.locator("#title").fill("Staff practice opening check");
  await page.locator("#note").fill("Fictional opening check completed.");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Staff practice opening check");
  await page.locator("#role").selectOption("manager");
  await expect(page.locator("#scope")).toContainText("manager");
  await page.getByRole("button", { name: "Staff training", exact: true }).click();
  await expect(page.locator("#assessment-form")).toBeVisible();
  const practice = state.records.find((record) => record.title === "Staff practice opening check")!;
  await page.locator("#assessment-source").selectOption(practice.id);
  await page.locator("#assessment-note").fill("Supervisor reviewed fictional evidence.");
  await page.getByRole("button", { name: "Save supervisor assessment" }).click();
  await expect(page.locator("#records")).toContainText("Assessment: Staff practice opening check");
  await expect(page.locator("#assessment-form")).toBeHidden();
  await page.locator("#role").selectOption("staff");
  await expect(page.locator("#scope")).toContainText("staff");
  await expect(page.locator("#assessment-panel")).toBeHidden();
  await expect(page.locator("#records")).toContainText("Practice assessment: demonstrated");

  await page.locator("#role").selectOption("manager");
  await expect(page.locator("#scope")).toContainText("manager");
  await page.getByRole("button", { name: "Menu & recipes", exact: true }).click();
  await page.locator("#title").fill("Fictional dish");
  await page.locator("#note").fill("Fictional recipe version one.");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Fictional dish");
  const recipe = state.records.find((record) => record.title === "Fictional dish")!;
  await page.getByRole("button", { name: "Allergens", exact: true }).click();
  await page.locator("#trace-source").selectOption(recipe.id);
  await page.locator("#note").fill("Reviewed fictional ingredient information.");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Allergen review: Fictional dish");
  const allergen = state.records.find((record) => record.sourceId === recipe.id)!;
  await page.getByRole("button", { name: "PPDS labels", exact: true }).click();
  await page.locator("#trace-source").selectOption(allergen.id);
  await page.locator("#note").fill("Compared fictional label with the reviewed version.");
  await page.getByRole("button", { name: "Save practice record" }).click();
  await expect(page.locator("#records")).toContainText("Label review: Fictional dish");
  await expect(page.locator("#trace-source option")).toHaveCount(1);
});

test("asset QR image decodes and produces linked history on each viewport", async ({ page }) => {
  const origin = "https://haccora.co.uk";
  const assets = new Map([
    ["/practice", ["src/lib/training-sandbox.html", "text/html"]],
    ["/training-sandbox.js", ["src/lib/training-sandbox.js", "text/javascript"]],
    ["/training-sandbox.css", ["src/lib/training-sandbox.css", "text/css"]],
    [
      "/training-qr-decoder.js",
      ["node_modules/@zxing/browser/umd/zxing-browser.min.js", "text/javascript"],
    ],
  ]);
  let state = initialSandboxState();
  let signedIn = false;
  let revision = 0;
  const media = new Map<string, { base64: string; mime: string; recordId: string }>();
  await page.route(origin + "/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const asset = assets.get(path);
    if (asset) {
      await route.fulfill({ contentType: asset[1], body: await readFile(asset[0], "utf8") });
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
    } else if (input.action === "asset-label") {
      const value = model.trainingAssetLabel(state, input.assetId);
      if (!value) {
        await route.fulfill({ status: 404, json: { error: "Asset not available" } });
        return;
      }
      await route.fulfill({
        json: {
          label: {
            value,
            qr:
              "data:image/svg+xml;charset=utf-8," +
              encodeURIComponent(renderSVG(value, { ecc: "M", border: 4 })),
          },
        },
      });
      return;
    } else if (input.action === "media-get") {
      const file = media.get(input.mediaId);
      const record = sandboxSnapshot(state).records.find(
        (item) => item.attachment?.id === input.mediaId,
      );
      if (!file || !record?.attachment) {
        await route.fulfill({ status: 404, json: { error: "Attachment unavailable" } });
        return;
      }
      await route.fulfill({ json: { media: { ...file, ...record.attachment } } });
      return;
    } else if (input.action !== "load") {
      const next = applySandboxAction(state, input);
      if (!next || input.revision !== revision) {
        await route.fulfill({ status: 400, json: { error: "Invalid action" } });
        return;
      }
      if (input.attachment) {
        const record = next.records.at(-1)!;
        const id = randomUUID();
        const bytes = Buffer.from(input.attachment.base64, "base64");
        record.attachment = {
          id,
          mime: input.attachment.mime,
          bytes: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        };
        media.set(id, {
          base64: input.attachment.base64,
          mime: input.attachment.mime,
          recordId: record.id,
        });
      }
      state = next;
      revision++;
    }
    await route.fulfill({ json: { snapshot: { ...sandboxSnapshot(state), revision } } });
  });
  await page.goto(origin + "/practice");
  await page.getByLabel("Training access code").fill("local-test-code-only");
  await page.getByRole("button", { name: "Open practice workspace" }).click();
  await page.getByRole("button", { name: "Equipment & QR scanner" }).click();
  await page.locator("#asset-name").fill("Practice oven");
  await page.locator("#asset-category").fill("Cooking");
  await page.locator("#asset-area").fill("Hot line");
  await page.getByRole("button", { name: "Create asset ID and QR" }).click();
  await expect(page.locator("#selected-asset-title")).toHaveText("Practice oven");
  await page.getByRole("button", { name: "Generate QR label" }).click();
  await expect(page.locator("#asset-qr")).toBeVisible();
  await expect(page.locator("#asset-token")).toHaveText(/^HACCORA-TRAINING:/);
  await page.locator("#asset-qr").evaluate(async (image: HTMLImageElement) => {
    await image.decode();
  });
  const image = await page.locator("#asset-qr").screenshot({ scale: "css" });
  await page
    .locator("#qr-image")
    .setInputFiles({ name: "training-label.png", mimeType: "image/png", buffer: image });
  await expect(page.locator("#asset-history")).toContainText("Reported scan: image");
  await page.locator("#asset-event-kind").selectOption("maintenance");
  await page.locator("#asset-note").fill("Service check complete");
  await page
    .locator("#asset-photo")
    .setInputFiles({ name: "practice-image.png", mimeType: "image/png", buffer: image });
  await page.getByRole("button", { name: "Save asset evidence" }).click();
  await expect(page.locator("#asset-history")).toContainText("Service check complete");
  await expect(page.locator("#asset-history")).toContainText("Linked scan:");
  await expect(page.locator("#asset-history")).toContainText("image/jpeg");
  await page.getByRole("button", { name: "View saved photo", exact: true }).click();
  await expect(page.locator("#media-player img")).toBeVisible();
  await expect(page.locator("#media-stamp")).toContainText("SHA-256");
  await page.getByRole("button", { name: "Close preview" }).click();
  const clip = Buffer.from(
    (await readFile("tests/fixtures/training-sandbox-video.base64.txt", "utf8")).trim(),
    "base64",
  );
  await page.locator("#asset-note").fill("Short practice video");
  await page
    .locator("#asset-video")
    .setInputFiles({ name: "training.webm", mimeType: "video/webm", buffer: clip });
  await page.getByRole("button", { name: "Save asset evidence" }).click();
  await expect(page.locator("#asset-history")).toContainText("Short practice video");
  await page.getByRole("button", { name: "Play saved video", exact: true }).click();
  await expect(page.locator("#media-player video")).toBeVisible();
  await expect(page.locator("#media-stamp")).toContainText("Short practice video");
  await page.getByRole("button", { name: "Close preview" }).click();
  await page.getByRole("button", { name: "Audit trail & reports" }).click();
  await expect(page.locator("#audit-rows")).toContainText("Service check complete");
  await page.locator("#role").selectOption("inspector");
  await expect(page.locator("#scope")).toContainText("inspector");
  await expect(page.locator("#asset-event-form")).toBeHidden();
  const layout = await page
    .locator("html")
    .evaluate((element) => ({ client: element.clientWidth, scroll: element.scrollWidth }));
  expect(layout.scroll).toBeLessThanOrEqual(layout.client + 1);
});
