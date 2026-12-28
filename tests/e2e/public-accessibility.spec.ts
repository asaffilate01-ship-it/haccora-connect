import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const publicRoutes = [
  "/",
  "/home",
  "/solutions/supplier-traceability",
  "/login",
  "/legal/privacy",
  "/legal/terms",
  "/legal/cookies",
  "/legal/company-details",
  "/legal/data-processing",
  "/legal/accessibility",
  "/legal/complaints",
];

for (const route of publicRoutes) {
  test(`${route} responds and has no automated WCAG A/AA violations`, async ({ page }) => {
    const browserErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") browserErrors.push(message.text());
    });
    page.on("pageerror", (error) => browserErrors.push(error.message));

    const response = await page.goto(route);
    expect(response?.status()).toBeLessThan(400);
    await expect(page.locator("body")).toContainText(/Haccora/i);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    expect(results.violations).toEqual([]);
    expect(browserErrors).toEqual([]);
  });
}

test("sign-in form is keyboard reachable and exposes named controls", async ({ page }) => {
  await page.goto("/login");
  const email = page.locator('input[type="email"]');
  const password = page.locator('input[type="password"]');

  await expect(email).toBeVisible();
  await expect(password).toBeVisible();
  await expect(email).toHaveAccessibleName(/e-?mail/i);
  await expect(password).toHaveAccessibleName(/password/i);

  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
});

test("marketing FAQs disclose complete answers and client navigation works", async ({ page }) => {
  await page.goto("/");
  const disclosures = page.locator("#faqs details");
  await expect(disclosures).toHaveCount(12);
  await disclosures.first().locator("summary").click();
  await expect(disclosures.first()).toContainText(/not approved or endorsed/i);

  await page
    .getByRole("link", { name: /sign in|login/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login$/);
});

test("hero product tour opens as a captioned first-party video with a transcript", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /see Haccora in the kitchen/i }).click();

  const dialog = page.getByRole("dialog", { name: /Haccora in 10 seconds/i });
  await expect(dialog).toBeVisible();
  const video = dialog.locator("video");
  await expect(video).toBeVisible();
  await expect(video.locator('source[type="video/mp4"]')).toHaveAttribute(
    "src",
    "/media/haccora-product-tour.mp4",
  );
  await expect(video.locator('track[kind="captions"]')).toHaveAttribute(
    "src",
    "/media/haccora-product-tour.en.vtt",
  );
  await dialog.getByText("Read the video transcript").click();
  await expect(dialog).toContainText(/does not guarantee an inspection outcome/i);

  const results = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("marketing layout has no horizontal overflow at phone, tablet or desktop widths", async ({
  page,
}) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 820, height: 1180 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const dimensions = await page.locator("html").evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  }
});

test("health endpoint exposes only non-sensitive readiness metadata", async ({ request }) => {
  const response = await request.get("/health.json");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toMatchObject({
    status: "ok",
    service: "haccora-web",
    release: expect.stringMatching(/^(?:[0-9a-f]{40}|unverified)$/),
  });
});

test("franchise estimate updates and carries the selected premises into sales enquiries", async ({
  page,
}) => {
  await page.goto("/pricing");
  const count = page.getByLabel("Operational food premises");
  const quote = page.getByRole("region", { name: "One network. Separate food businesses." });
  await expect(count).toHaveValue("5");
  await expect(quote.getByText("£149.99", { exact: true })).toBeVisible();

  await count.fill("10");
  await expect(quote.getByText("£274.94", { exact: true })).toBeVisible();
  await count.fill("0");
  await expect(quote.getByText("Enter a valid location count")).toBeVisible();
  await expect(quote.getByRole("link", { name: "Request franchise early access" })).toHaveCount(0);

  await count.fill("10");
  await quote.getByRole("link", { name: "Request franchise early access" }).click();
  await expect(page).toHaveURL(/\/contact\?franchiseSites=10$/);
  await expect(page.getByRole("spinbutton", { name: "Number of premises" })).toHaveValue("10");
  await expect(page.getByRole("combobox", { name: "How can we help?" })).toHaveValue("sales");
  await expect(page.getByRole("textbox", { name: "Tell us what you need" })).toHaveValue(
    /Haccora Franchise early access/,
  );
});

test("sector visuals load locally and lead to trial enquiries", async ({ page }) => {
  const paths = [
    "/industries/restaurants-and-cafes",
    "/industries/takeaways-and-fast-food",
    "/industries/pubs-and-bars",
    "/industries/care-homes-and-schools",
  ];
  await page.goto("/");
  const gallery = page.getByRole("navigation", { name: "Industry sector guides" });
  await expect(gallery.getByRole("link")).toHaveCount(paths.length);
  for (const [index, path] of paths.entries()) {
    const link = gallery.getByRole("link").nth(index);
    await expect(link).toHaveAttribute("href", path);
    const image = link.locator("img");
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBeGreaterThan(0);
  }

  for (const path of paths) {
    await page.goto(path);
    const image = page.locator('figure img[src^="/images/sectors/"]');
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute("alt", /Illustration of/);
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBeGreaterThan(0);
    await expect(page.getByRole("link", { name: "Request a sector trial" })).toHaveAttribute(
      "href",
      "/contact?interest=trial",
    );
    const dimensions = await page.locator("html").evaluate((element) => ({
      client: element.clientWidth,
      scroll: element.scrollWidth,
    }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);
  }
  await page.getByRole("link", { name: "Request a sector trial" }).click();
  await expect(page).toHaveURL(/\/contact\?interest=trial$/);
  await expect(page.getByRole("heading", { name: /Request your two-month trial/ })).toBeVisible();
});

test("solution guides expose canonical metadata and a real blank CSV", async ({ page }) => {
  await page.goto("/solutions/temperature-logs");
  await expect(page.getByRole("heading", { name: "Digital temperature records" })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://haccora.co.uk/solutions/temperature-logs",
  );
  const worksheet = page.getByRole("link", { name: "Download CSV" });
  await expect(worksheet).toHaveAttribute("download", "haccora-temperature-logs-worksheet.csv");
  const href = await worksheet.getAttribute("href");
  expect(decodeURIComponent(href ?? "")).toContain('"Actual reading","Unit"');
  const sitemap = await page.request.get("/sitemap.xml");
  expect(await sitemap.text()).toContain("https://haccora.co.uk/solutions/temperature-logs");
});

test("solution enquiries retain a clear topic and supplier partnership option", async ({
  page,
}) => {
  await page.goto("/solutions/supplier-traceability");
  await page.getByRole("link", { name: "Supplier enquiry" }).click();
  await expect(page).toHaveURL(/interest=supplier-partner/);
  await expect(page.getByText("Enquiring about:")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "How can we help?" })).toHaveValue("partnership");
  await expect(page.getByRole("button", { name: "Get In Touch" })).toBeVisible();
});

test("UK paper templates lead to the short reviewed trial on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const slug of ["opening-checklist", "temperature-logs", "allergen-matrix"]) {
    await page.goto("/solutions/" + slug);
    const path = "/downloads/haccora-" + slug + ".pdf";
    await expect(page.getByRole("link", { name: "Download PDF" })).toHaveAttribute("href", path);
    const pdf = await page.request.get(path);
    expect(pdf.ok()).toBeTruthy();
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  await page.getByRole("link", { name: "Request a two-month trial", exact: true }).last().click();
  await expect(page).toHaveURL(/interest=trial/);
  await expect(
    page.getByRole("button", { name: "Request two-month trial", exact: true }),
  ).toBeVisible();
  await expect(page.locator('form:has(input[name="consent"]) :required:visible')).toHaveCount(4);
});

test("public menu connects pricing, help and status without training prompts", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.locator('a[href*="/practice"],a[href*="/demo"],a[href*="access=demo"]'),
  ).toHaveCount(0);
  const origin = page.url();
  const menu = page.getByRole("button", { name: "Open menu" });
  const mobile = await menu.isVisible();
  if (mobile) await menu.click();
  const nav = page.getByRole("navigation", {
    name: mobile ? "Mobile navigation" : "Primary",
    exact: true,
  });
  await nav.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByLabel("Operational food premises")).toBeVisible();
  if (mobile) await menu.click();
  await nav.getByRole("link", { name: "Help", exact: true }).click();
  await expect(page).toHaveURL(/\/help$/);
  await page.getByRole("link", { name: "Check service status", exact: true }).click();
  await expect(page).toHaveURL(new URL("/status", origin).href);
  await expect(page.getByText("Responding", { exact: true })).toBeVisible();
  await page.route("**/health.json", (r) => r.fulfill({ status: 503, body: "unavailable" }));
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText("Unable to reach website")).toBeVisible();
});

test("installed launch opens the public home and keeps the primary pages accessible", async ({
  page,
}) => {
  await page.goto("/?launch=pwa");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Safer kitchens");
  await expect(page.getByRole("button", { name: /see haccora in the kitchen/i })).toBeEnabled();
  await expect(page).toHaveURL(/launch=pwa/);
  await expect(page.locator(".public-tabs a")).toHaveCount(5);
  await page.goto("/pricing");
  await page.locator('a[href="/contact?interest=trial&plan=group"]').first().click();
  await expect(page.getByText("Selected plan Group", { exact: true })).toBeVisible();
  await page.goto("/contact?interest=trial&plan=unlisted");
  await expect(page.getByText(/Selected plan/)).toHaveCount(0);
  await page.goto("/blog#templates");
  await expect(page.locator("#templates")).toBeVisible();
  await expect(page.getByRole("link", { name: /Opening checklist/ }).first()).toHaveAttribute(
    "href",
    "/solutions/opening-checklist",
  );
});
