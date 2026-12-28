// Standalone synthetic acceptance. No app server, credentials or Stripe SDK required.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { simulation } from "./helpers/checkout-simulation.mjs";

const s = simulation();
const origin = "https://example.test/app/billing";
const stubs = {
  "@tanstack/react-router": "export const createFileRoute = () => x => x.component",
  "lucide-react":
    "export const Check=()=>null, CreditCard=Check, ExternalLink=Check, Loader2=Check, ShieldCheck=Check, Users=Check, MapPin=Check",
  sonner: "export const toast={error: message=>{throw Error(message)}}",
  "@/components/BusinessServicePrompt": "export const BusinessServicePrompt=()=>null",
  "@/components/PaymentTestModeBanner": "export const PaymentTestModeBanner=()=>null",
  "@/lib/auth":
    "export const useAuth=()=>({user:{id:'owner',role:'owner',organizationId:'" +
    s.profile.organization_id +
    "'}})",
  "@/integrations/supabase/haccora-client":
    "export const supabase={from:()=>supabase,select:()=>supabase,eq:()=>supabase,maybeSingle:()=>({data:" +
    JSON.stringify(s.contract) +
    "})}",
  "@/lib/training-host": "export const isTrainingHost=()=>false",
  "@stripe/stripe-js": "export const loadStripe=()=>null",
  "@stripe/react-stripe-js": `
    export const EmbeddedCheckoutProvider=({options})=><output data-testid="form">{options.clientSecret}</output>
    export const EmbeddedCheckout=()=>null`,
  "@/utils/payments.functions":
    "export const createCheckoutSession=({data})=>window.runCheckout(data), createPortalSession=()=>{throw Error('unexpected portal request')}",
};
const bundle = await build({
  stdin: {
    contents: `
    import { createRoot } from 'react-dom/client';
    import { Route } from './src/routes/app.billing.tsx';
    createRoot(document.body).render(<Route/>);`,
    resolveDir: process.cwd(),
    loader: "jsx",
  },
  define: { "import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN": JSON.stringify("pk_test_synthetic") },
  bundle: true,
  write: false,
  jsx: "automatic",
  plugins: [
    {
      name: "synthetic",
      setup(b) {
        b.onResolve({ filter: /.*/ }, ({ path }) =>
          Object.hasOwn(stubs, path) ? { path, namespace: "stub" } : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({
          contents: stubs[path],
          loader: "jsx",
          resolveDir: process.cwd(),
        }));
      },
    },
  ],
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--disable-gpu"],
});
try {
  const desktop = await browser.newContext();
  const phone = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  let disconnect = false;
  let delayNext = false;
  const held = Promise.withResolvers();
  const release = Promise.withResolvers();
  async function tab(context) {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) =>
      route.request().url() === origin
        ? route.fulfill({
            contentType: "text/html",
            body: '<!doctype html><meta name="viewport" content="width=device-width"><body></body>',
          })
        : route.abort(),
    );
    await page.exposeFunction("runCheckout", async ({ priceId, ...options }) => {
      const plan = priceId.match(/^haccora_(food_cart|complete|group)_monthly$/)[1];
      const result = await s.run(plan, options);
      if (delayNext && !options.verifySessionId) {
        delayNext = false;
        held.resolve();
        await release.promise;
      }
      if (disconnect && options.replaceSessionId) {
        disconnect = false;
        throw Error("simulated dropped response");
      }
      return result;
    });
    await page.clock.install();
    await page.goto(origin);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    return page;
  }
  const [a, b, m] = await Promise.all([tab(desktop), tab(desktop), tab(phone)]);
  const select = (p, name) =>
    p
      .locator("article")
      .filter({ has: p.getByText(name, { exact: true }) })
      .getByRole("button")
      .click();
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const form = (p, n) =>
    p
      .getByTestId("form")
      .filter({ hasText: "synthetic-" + n })
      .waitFor();
  const confirm = (p) => button(p, "Switch to selected plan");
  const retry = (p) => button(p, "Check again");
  const focus = (p) => p.evaluate(() => window.dispatchEvent(new Event("focus")));
  // Force three in-flight handler calls. The two tabs want the same plan.
  const gate = Promise.withResolvers();
  const first = Promise.withResolvers();
  const create = s.sessions.create;
  let waiting = 0;
  s.sessions.create = async (...args) => {
    if (++waiting === 3) gate.resolve();
    await gate.promise;
    if (args[0].metadata.haccora_plan === "group") await first.promise;
    const result = create(...args);
    first.resolve();
    return result;
  };
  await Promise.all([select(a, "Complete"), select(b, "Complete"), select(m, "Group")]);
  await Promise.all([form(a, 1), form(b, 1), retry(m).waitFor()]);
  assert.equal(s.history.length, 1);
  assert.equal(s.attempts.length, 3);
  assert.equal(new Set(s.attempts).size, 1);
  s.sessions.create = create;
  console.log("PASS two tabs share one checkout, mobile conflict offers recovery");

  await retry(m).click();
  await confirm(m).waitFor();
  await select(b, "Essentials");
  await confirm(b).click();
  await form(b, 2);
  await confirm(m).click();
  await retry(m).waitFor();
  assert.equal(s.history.length, 2);
  assert.equal(s.history[0].status, "open");
  await focus(a);
  await retry(a).waitFor();
  assert.equal(await a.getByTestId("form").count(), 0);
  console.log("PASS stale confirmation preserves newer plan, returning tab removes stale form");

  delayNext = true;
  await select(a, "Essentials");
  await held.promise;
  await a.clock.fastForward(46000);
  await retry(a).waitFor();

  await retry(m).click();
  disconnect = true;
  await confirm(m).click();
  await retry(m).waitFor();
  assert.equal(disconnect, false);
  await retry(m).click();
  await form(m, 3);
  assert.equal(s.history.length, 3);
  assert.deepEqual(
    s.history.map((x) => x.status),
    ["open", "expired", "expired"],
  );
  console.log("PASS mobile recovers a dropped response without another create");

  await retry(a).click();
  await confirm(a).waitFor();
  release.resolve();
  await a.evaluate(
    () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  assert.equal(await a.getByTestId("form").count(), 0);
  assert.equal(await confirm(a).isVisible(), true);
  console.log("PASS an unanswered request times out and its late secret stays discarded");

  Object.assign(s.history[0], {
    status: "complete",
    payment_status: "paid",
    subscription: "sub_1",
  });
  await focus(m);
  await retry(m).waitFor();
  await retry(m).click();
  await m.getByText(/Checkout changed/).waitFor();
  await select(b, "Group");
  await retry(b).waitFor();
  assert.equal(await m.getByTestId("form").count(), 0);
  assert.equal(s.history.length, 3);
  assert.equal(s.attempts.length, 5);
  assert.deepEqual(errors, []);
  console.log("PASS completed payment blocks both devices before webhook sync", browser.version());
} finally {
  await browser.close();
}
