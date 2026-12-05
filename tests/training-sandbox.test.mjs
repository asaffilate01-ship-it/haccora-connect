import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const scenarios = await read("shared/uk-demo-scenarios.json");
const model = (await read("src/lib/training-sandbox-model.ts")).replace(
  'import scenarios from "../../shared/uk-demo-scenarios.json";',
  "const scenarios = " + scenarios + ";",
);
const code = ts.transpileModule(model, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { initialSandboxState, applySandboxAction, sandboxSnapshot } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("a fresh practice session includes five business types and a franchise partner", () => {
  const state = initialSandboxState();
  assert.equal(state.businesses.length, 6);
  assert.ok(state.businesses.some((item) => item.id === "multi-branch" && item.sites.length === 3));
  assert.equal(sandboxSnapshot(state).roles.length, 8);
  const next = applySandboxAction(state, {
    action: "add-business",
    name: "Practice cafe",
    site: "Kitchen",
  });
  assert.equal(next.businesses.length, 7);
  assert.equal(next.business, "new-business");
  assert.equal(
    applySandboxAction(next, { action: "add-business", name: "Other", site: "Kitchen" }),
    null,
  );
  assert.equal(sandboxSnapshot(next).records.length, 0);
  assert.equal(initialSandboxState().businesses.length, 6);
});

test("record writes are scoped to the current fictional business, site and role", () => {
  const state = initialSandboxState();
  const input = {
    action: "record",
    module: "checks",
    title: "Opening check",
    result: "recorded",
    note: "Practice only",
  };
  const next = applySandboxAction(state, input);
  assert.equal(next.records.length, state.records.length + 1);
  assert.equal(next.records.at(-1).business, state.business);
  const inspector = applySandboxAction(next, {
    action: "switch",
    business: next.business,
    site: next.site,
    role: "inspector",
  });
  assert.equal(applySandboxAction(inspector, input), null);
  const auditor = { ...next, role: "platform_auditor" };
  assert.equal(applySandboxAction(auditor, { ...input, module: "billing" }), null);
  assert.equal(
    applySandboxAction(next, { action: "switch", business: "real", site: "Other", role: "owner" }),
    null,
  );
});

test("the sandbox never calls production tables or grants real auth roles", async () => {
  const service = await read("src/lib/training-sandbox.server.ts");
  const server = await read("src/server.ts");
  assert.match(service, /__Host-haccora-training/);
  assert.match(service, /Secure; HttpOnly; SameSite=Strict/);
  assert.match(service, /request.headers.get\("Origin"\) !== url.origin/);
  assert.match(service, /\.eq\("generation", generation\)/);
  assert.match(service, /\.eq\("revision", result.data.revision\)/);
  assert.match(service, /input.revision !== result.data.revision/);
  assert.match(server, /!isTrainingSandboxOrigin\(url.origin\)/);
  assert.doesNotMatch(service, /auth\.admin|platform_operators|organization_memberships|\.rpc\(/);
  assert.ok(
    server.indexOf("await handleTrainingSandbox(request)") <
      server.indexOf("await getServerEntry()"),
  );
  const browser = await read("src/lib/training-sandbox.js");
  assert.doesNotMatch(browser, /innerHTML|localStorage|sessionStorage/);
  new Function(browser);
});

test("temperature exceptions flow into corrective action resolution without losing the source", () => {
  const state = initialSandboxState();
  const logged = applySandboxAction(state, {
    action: "record",
    module: "temperature",
    title: "Fridge check",
    result: "recorded",
    note: "Fictional high reading",
    temperatureC: 8,
  });
  const source = logged.records.at(-1);
  assert.equal(source.result, "review");
  assert.ok(sandboxSnapshot(logged).openIssues.some((item) => item.id === source.id));
  const staff = { ...logged, role: "staff" };
  assert.equal(applySandboxAction(staff, { action: "resolve", id: source.id, note: "Done" }), null);
  const manager = { ...logged, role: "manager" };
  const resolved = applySandboxAction(manager, {
    action: "resolve",
    id: source.id,
    note: "Investigated and rechecked",
  });
  assert.equal(resolved.records.at(-1).sourceId, source.id);
  assert.ok(resolved.records.some((item) => item.id === source.id && item.result === "review"));
  assert.ok(!sandboxSnapshot(resolved).openIssues.some((item) => item.id === source.id));
  assert.equal(
    applySandboxAction(resolved, { action: "resolve", id: source.id, note: "Again" }),
    null,
  );
  assert.ok(sandboxSnapshot(resolved).modules.find((item) => item.id === "actions").completed);
});

test("accepted deliveries create exactly one linked stock receipt and review holds stock", () => {
  const state = initialSandboxState();
  const input = {
    action: "record",
    module: "goods-in",
    title: "Delivery",
    result: "recorded",
    note: "Accepted",
    batch: "BATCH-01",
    quantity: 12,
  };
  const received = applySandboxAction(state, input);
  assert.equal(received.records.length, state.records.length + 2);
  const [delivery, receipt] = received.records.slice(-2);
  assert.equal(receipt.module, "stock");
  assert.equal(receipt.sourceId, delivery.id);
  assert.equal(receipt.batch, "BATCH-01");
  assert.equal(receipt.quantity, 12);
  const held = applySandboxAction(state, { ...input, result: "review" });
  assert.equal(held.records.length, state.records.length + 1);
  assert.ok(sandboxSnapshot(held).openIssues.some((item) => item.batch === "BATCH-01"));
  assert.equal(applySandboxAction(state, { ...input, quantity: 0 }), null);
});

test("each module has a guided example and read-only progress cannot mutate evidence", () => {
  const state = initialSandboxState();
  assert.ok(
    sandboxSnapshot(state).modules.every(
      (item) => item.lesson && item.explanation && item.example && item.next,
    ),
  );
  const inspector = { ...state, role: "inspector" };
  const evidence = inspector.records.find(
    (item) =>
      item.business === inspector.business &&
      item.site === inspector.site &&
      item.module === "checks",
  );
  const reviewed = applySandboxAction(inspector, { action: "review-evidence", id: evidence.id });
  assert.deepEqual(reviewed.records, inspector.records);
  assert.ok(sandboxSnapshot(reviewed).modules.find((item) => item.id === "checks").completed);
  assert.equal(applySandboxAction(inspector, { action: "review-evidence", id: "unknown" }), null);
});

test("equipment identifiers, scans and maintenance are scoped and retained", () => {
  const state = initialSandboxState();
  const before = sandboxSnapshot(state).assets.length;
  const registered = applySandboxAction(state, {
    action: "asset-register",
    name: "Training oven",
    category: "Cooking",
    area: "Hot line",
  });
  assert.equal(sandboxSnapshot(registered).assets.length, before + 1);
  const asset = sandboxSnapshot(registered).assets.at(-1);
  assert.match(asset.code, /^TR-EQ-/);
  const scan = applySandboxAction(registered, {
    action: "asset-scan",
    code: "HACCORA-TRAINING:" + asset.id,
    scanSource: "image",
    deviceAt: "2026-12-05T12:00:00Z",
    geo: { status: "provided", latitude: 51.123456, longitude: -0.123456, accuracy: 9 },
  });
  const event = scan.records.at(-1);
  assert.equal(event.geo.latitude, 51.1235);
  assert.equal(event.eventKind, "scan");
  assert.equal(event.deviceAt, "2026-12-05T12:00:00.000Z");
  assert.equal(
    applySandboxAction(scan, {
      action: "asset-scan",
      code: "https://haccora.co.uk/app/assets/real",
      scanSource: "camera",
    }),
    null,
  );
  const checked = applySandboxAction(scan, {
    action: "asset-event",
    assetId: asset.id,
    eventKind: "check",
    note: "Fictional exception",
    result: "review",
    scanId: event.id,
  });
  assert.equal(checked.records.at(-1).sourceId, event.id);
  assert.ok(sandboxSnapshot(checked).openIssues.some((item) => item.assetId === asset.id));
  assert.equal(
    applySandboxAction(
      { ...checked, role: "inspector" },
      {
        action: "asset-event",
        assetId: asset.id,
        eventKind: "check",
        note: "Denied",
        result: "recorded",
      },
    ),
    null,
  );
  assert.equal(
    applySandboxAction(
      { ...checked, site: "Different premises" },
      { action: "asset-scan", code: asset.code, scanSource: "manual" },
    ),
    null,
  );
});

test("every seeded business and premises exposes scoped evidence for all eight practice roles", () => {
  const state = initialSandboxState();
  const roles = sandboxSnapshot(state).roles;
  for (const business of state.businesses) {
    for (const site of business.sites) {
      for (const role of roles) {
        const selected = applySandboxAction(state, {
          action: "switch",
          business: business.id,
          site,
          role,
        });
        assert.ok(selected, `${business.id} / ${site} / ${role}`);
        const snapshot = sandboxSnapshot(selected);
        assert.equal(snapshot.business, business.id);
        assert.equal(snapshot.site, site);
        assert.equal(snapshot.role, role);
        assert.ok(snapshot.modules.length > 0);
        for (const record of [...snapshot.records, ...snapshot.openIssues, ...snapshot.assets]) {
          assert.equal(record.business, business.id);
          assert.equal(record.site, site);
        }
        if (role === "inspector" || role === "platform_auditor") {
          assert.ok(snapshot.modules.every((item) => !item.writable));
        }
      }
    }
  }
});

test("training billing permissions match the documented production role boundaries", () => {
  const state = initialSandboxState();
  const input = {
    action: "record",
    module: "billing",
    title: "Practice subscription",
    result: "recorded",
    note: "Fictional billing review only",
  };
  for (const role of sandboxSnapshot(state).roles) {
    const selected = { ...state, role };
    const billing = sandboxSnapshot(selected).modules.find((item) => item.id === "billing");
    if (role === "owner" || role === "platform_owner") {
      assert.equal(billing?.writable, true);
      assert.ok(applySandboxAction(selected, input));
    } else if (role === "platform_auditor") {
      assert.equal(billing?.writable, false);
      assert.equal(applySandboxAction(selected, input), null);
    } else {
      assert.equal(billing, undefined);
      assert.equal(applySandboxAction(selected, input), null);
    }
  }
});

test("training traces and mock recalls link to accepted stock without granting cross-site access", () => {
  const state = initialSandboxState();
  const deliveryInput = {
    action: "record",
    module: "goods-in",
    title: "Training delivery",
    note: "Fictional accepted batch",
    result: "recorded",
    batch: "TRAIN-TRACE-01",
    quantity: 12,
  };
  const received = applySandboxAction(state, deliveryInput);
  const delivery = received.records.at(-2);
  const traceInput = {
    action: "record",
    module: "traceability",
    title: "Trace",
    note: "Matched the receipt",
    result: "recorded",
    sourceId: delivery.id,
  };
  const recallInput = {
    ...traceInput,
    module: "recalls",
    note: "Fictional containment plan",
  };
  assert.equal(applySandboxAction(received, recallInput), null);
  const traced = applySandboxAction({ ...received, role: "staff" }, traceInput);
  const trace = traced.records.at(-1);
  assert.equal(trace.sourceId, delivery.id);
  assert.equal(trace.batch, delivery.batch);
  assert.equal(trace.quantity, 12);
  assert.equal(applySandboxAction(traced, traceInput), null);
  assert.equal(applySandboxAction(traced, recallInput), null);
  assert.equal(applySandboxAction({ ...received, site: "Different premises" }, traceInput), null);
  const recalled = applySandboxAction({ ...traced, role: "manager" }, recallInput);
  const recall = recalled.records.at(-1);
  assert.equal(recall.sourceId, trace.id);
  assert.equal(recall.result, "review");
  assert.equal(recall.batch, "TRAIN-TRACE-01");
  assert.equal(applySandboxAction(recalled, recallInput), null);
  assert.ok(sandboxSnapshot(recalled).openIssues.some((item) => item.id === recall.id));
  const resolved = applySandboxAction(recalled, {
    action: "resolve",
    id: recall.id,
    note: "Fictional follow-up completed",
  });
  assert.equal(resolved.records.at(-1).sourceId, recall.id);
  assert.equal(resolved.records.at(-1).batch, recall.batch);
  const inspector = { ...resolved, role: "inspector" };
  assert.equal(sandboxSnapshot(inspector).traceSources.length, 0);
  assert.ok(sandboxSnapshot(inspector).records.some((item) => item.id === recall.id));
  assert.equal(applySandboxAction(inspector, recallInput), null);
  const held = applySandboxAction(state, { ...deliveryInput, result: "review" });
  assert.equal(sandboxSnapshot(held).traceSources.length, 0);
});

test("supervisor assessments are linked, scoped, role-bound and cannot be repeated", () => {
  const state = { ...initialSandboxState(), role: "staff" };
  const completed = applySandboxAction(state, {
    action: "record",
    module: "checks",
    title: "Practice opening check",
    note: "Fictional opening checks completed",
    result: "recorded",
  });
  const source = completed.records.at(-1);
  const input = {
    action: "assess-practice",
    id: source.id,
    outcome: "demonstrated",
    note: "Supervisor reviewed fictional evidence",
  };
  assert.equal(applySandboxAction(completed, input), null);
  const manager = { ...completed, role: "manager" };
  assert.equal(sandboxSnapshot(manager).assessmentCandidates.length, 1);
  const assessed = applySandboxAction(manager, input);
  const decision = assessed.records.at(-1);
  assert.equal(decision.sourceId, source.id);
  assert.equal(decision.learnerRole, "staff");
  assert.equal(decision.assessmentOutcome, "demonstrated");
  assert.equal(decision.actor, "manager");
  assert.deepEqual(assessed.records.at(-2), source);
  assert.equal(applySandboxAction(assessed, input), null);
  assert.equal(applySandboxAction({ ...manager, site: "Other premises" }, input), null);
  assert.equal(applySandboxAction({ ...manager, role: "inspector" }, input), null);
  assert.equal(sandboxSnapshot(assessed).assessmentCandidates.length, 0);
  assert.ok(
    sandboxSnapshot({ ...assessed, role: "staff" }).records.some(
      (record) => record.id === decision.id,
    ),
  );
});

test("unresolved exceptions cannot be assessed as demonstrated", () => {
  const state = { ...initialSandboxState(), role: "staff" };
  const logged = applySandboxAction(state, {
    action: "record",
    module: "temperature",
    title: "Fictional fridge exception",
    note: "Needs review",
    result: "recorded",
    temperatureC: 8,
  });
  const manager = { ...logged, role: "manager" };
  const source = logged.records.at(-1);
  const input = {
    action: "assess-practice",
    id: source.id,
    outcome: "demonstrated",
    note: "Supervisor reviewed",
  };
  assert.equal(applySandboxAction(manager, input), null);
  const repeat = applySandboxAction(manager, { ...input, outcome: "repeat" });
  assert.equal(repeat.records.at(-1).assessmentOutcome, "repeat");
  assert.ok(sandboxSnapshot(repeat).openIssues.some((item) => item.id === source.id));
});

test("recipe changes require a new allergen review before a practice PPDS label review", () => {
  const state = initialSandboxState();
  const recipeInput = {
    action: "record",
    module: "menu",
    title: "Fictional dish",
    note: "Version one ingredients",
    result: "recorded",
  };
  const reviewed = applySandboxAction(state, recipeInput);
  const recipe = reviewed.records.at(-1);
  const allergenInput = {
    ...recipeInput,
    module: "allergens",
    sourceId: recipe.id,
    note: "Checked fictional supplier information",
  };
  const labelInput = { ...allergenInput, module: "labels" };
  assert.equal(applySandboxAction(reviewed, labelInput), null);
  assert.equal(applySandboxAction({ ...reviewed, role: "inspector" }, allergenInput), null);
  const flagged = applySandboxAction(reviewed, { ...allergenInput, result: "review" });
  const issue = flagged.records.at(-1);
  assert.equal(issue.sourceId, recipe.id);
  assert.equal(sandboxSnapshot(flagged).recipeSources.labels.length, 0);
  assert.equal(sandboxSnapshot(flagged).recipeSources.allergens.length, 0);
  const resolved = applySandboxAction(flagged, {
    action: "resolve",
    id: issue.id,
    note: "Fictional discrepancy investigated",
  });
  assert.equal(sandboxSnapshot(resolved).recipeSources.labels.length, 0);
  const approved = applySandboxAction(resolved, allergenInput);
  const review = approved.records.at(-1);
  assert.equal(review.sourceId, recipe.id);
  assert.equal(applySandboxAction(approved, allergenInput), null);
  const label = applySandboxAction(approved, { ...labelInput, sourceId: review.id });
  assert.equal(label.records.at(-1).sourceId, review.id);
  assert.equal(applySandboxAction(label, { ...labelInput, sourceId: review.id }), null);
  const revised = applySandboxAction(label, { ...recipeInput, note: "Version two ingredients" });
  assert.equal(sandboxSnapshot(revised).recipeSources.labels.length, 0);
  assert.equal(applySandboxAction(revised, allergenInput), null);
  assert.equal(applySandboxAction(revised, { ...labelInput, sourceId: review.id }), null);
  const latest = revised.records.at(-1);
  assert.equal(sandboxSnapshot(revised).recipeSources.allergens[0].id, latest.id);
  assert.equal(
    sandboxSnapshot({ ...revised, site: "Other premises" }).recipeSources.allergens.length,
    0,
  );
  const inspector = sandboxSnapshot({ ...revised, role: "inspector" });
  assert.ok(inspector.records.some((record) => record.id === recipe.id));
  assert.ok(inspector.records.some((record) => record.id === review.id));
  assert.equal(inspector.recipeSources.labels.length, 0);
});
