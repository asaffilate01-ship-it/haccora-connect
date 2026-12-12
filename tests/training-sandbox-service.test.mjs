import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { renderSVG } from "uqr";
import { verifyHostedTraining } from "../scripts/check-hosted-training.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const compile = (source, require) => {
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("require", "exports", output)(require, exports);
  return exports;
};
const scenarios = JSON.parse(await read("shared/uk-demo-scenarios.json"));
const model = compile(await read("src/lib/training-sandbox-model.ts"), (path) => {
  assert.equal(path, "../../shared/uk-demo-scenarios.json");
  return { default: scenarios };
});
const host = compile(await read("src/lib/training-host.ts"), () => {
  throw Error("Unexpected import");
});
const service = await read("src/lib/training-sandbox.server.ts");
const code = "test-only-private-code";
const origin = "https://haccora.co.uk";

function fakeDatabase() {
  const tables = {
    training_sandbox_settings: [
      {
        singleton: true,
        enabled: true,
        code_digest: createHash("sha256").update(code).digest("hex"),
        generation: "test-generation",
      },
    ],
    training_sandbox_sessions: [],
    training_sandbox_media: [],
  };
  let calls = 0;
  const db = {
    from(table) {
      assert.ok(Object.hasOwn(tables, table), "Only sandbox tables can be queried");
      calls++;
      let mode = "select";
      let patch = null;
      let single = false;
      let count = false;
      const filters = [];
      const query = {
        select(_columns, options) {
          count = options?.count === "exact";
          return query;
        },
        insert(row) {
          mode = "insert";
          patch = row;
          return query;
        },
        update(row) {
          mode = "update";
          patch = row;
          return query;
        },
        delete() {
          mode = "delete";
          return query;
        },
        eq(key, value) {
          filters.push((row) => row[key] === value);
          return query;
        },
        gt(key, value) {
          filters.push((row) => row[key] > value);
          return query;
        },
        lte(key, value) {
          filters.push((row) => row[key] <= value);
          return query;
        },
        maybeSingle() {
          single = true;
          return query;
        },
        then(resolve, reject) {
          try {
            const rows = tables[table];
            const matched = rows.filter((row) => filters.every((filter) => filter(row)));
            if (mode === "insert") rows.push(structuredClone({ revision: 0, ...patch }));
            if (mode === "delete") tables[table] = rows.filter((row) => !matched.includes(row));
            if (mode === "update") {
              for (const row of matched) Object.assign(row, structuredClone(patch));
            }
            return Promise.resolve({
              error: null,
              data: single ? structuredClone(matched[0] ?? null) : structuredClone(matched),
              count: count ? matched.length : null,
            }).then(resolve, reject);
          } catch (error) {
            return Promise.reject(error).then(resolve, reject);
          }
        },
      };
      return query;
    },
  };
  const { handleTrainingSandbox } = compile(service, (path) => {
    if (path === "./training-host") return host;
    if (path === "./qr")
      return {
        renderQrDataUrl: (value) => "data:image/svg+xml," + encodeURIComponent(renderSVG(value)),
      };
    if (path === "./training-sandbox-model") return model;
    if (path === "../integrations/supabase/client.server") return { supabaseAdmin: db };
    throw Error("Unexpected import: " + path);
  });
  return { handleTrainingSandbox, tables, calls: () => calls };
}

async function call(handle, input, cookie, requestOrigin = origin) {
  const response = await handle(
    new Request(origin + "/api/training-sandbox", {
      method: "POST",
      headers: {
        Origin: requestOrigin,
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
        ...(input.attachment ? { "X-Haccora-Training-Media": "1" } : {}),
      },
      body: JSON.stringify(input),
    }),
  );
  const header = response.headers.get("Set-Cookie");
  return {
    status: response.status,
    body: await response.json(),
    cookie: header?.split(";")[0],
    header,
  };
}

test("sandbox rejects cross-origin and unauthenticated traffic before reading the database", async () => {
  const fixture = fakeDatabase();
  const handle = fixture.handleTrainingSandbox;
  assert.equal((await call(handle, { action: "load" })).status, 401);
  assert.equal((await call(handle, { action: "unknown" })).status, 400);
  assert.equal((await call(handle, { action: "login", code: "short" })).status, 401);
  assert.equal(
    (await call(handle, { action: "login", code }, "", "https://example.invalid")).status,
    403,
  );
  assert.equal(fixture.calls(), 0);
  assert.equal(
    (await call(handle, { action: "login", code: "wrong-private-test-code" })).status,
    401,
  );
  assert.equal(fixture.tables.training_sandbox_sessions.length, 0);
});

test("actual API handler uses isolated expiring sessions and rejects stale changes", async () => {
  const fixture = fakeDatabase();
  const handle = fixture.handleTrainingSandbox;
  const a = await call(handle, { action: "login", code });
  const b = await call(handle, { action: "login", code });
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.notEqual(a.cookie, b.cookie);
  assert.match(a.header, /Secure; HttpOnly; SameSite=Strict/);
  assert.doesNotMatch(JSON.stringify(a.body), new RegExp(code));
  assert.equal(fixture.tables.training_sandbox_sessions.length, 2);
  const added = await call(
    handle,
    { action: "add-business", revision: 0, name: "Training cafe", site: "Kitchen" },
    a.cookie,
  );
  assert.equal(added.status, 200);
  assert.equal(added.body.snapshot.businesses.length, 7);
  assert.equal(
    (await call(handle, { action: "load" }, b.cookie)).body.snapshot.businesses.length,
    6,
  );
  const stale = await call(handle, { action: "reset", revision: 0 }, a.cookie);
  assert.equal(stale.status, 409);
  const out = await call(handle, { action: "logout" }, a.cookie);
  assert.equal(out.status, 200);
  assert.match(out.header, /Max-Age=0/);
  assert.equal((await call(handle, { action: "load" }, a.cookie)).status, 401);
  assert.equal((await call(handle, { action: "load" }, b.cookie)).status, 200);
  fixture.tables.training_sandbox_sessions[0].expires_at = "2000-01-01T00:00:00.000Z";
  assert.equal((await call(handle, { action: "load" }, b.cookie)).status, 401);
});

test("asset labels and scans use only the current fictional premises", async () => {
  const fixture = fakeDatabase();
  const handle = fixture.handleTrainingSandbox;
  const login = await call(handle, { action: "login", code });
  const asset = login.body.snapshot.assets[0];
  const label = await call(
    handle,
    { action: "asset-label", assetId: asset.id, revision: 0 },
    login.cookie,
  );
  assert.equal(label.status, 200);
  assert.match(label.body.label.value, /^HACCORA-TRAINING:/);
  assert.match(label.body.label.qr, /^data:image\/svg\+xml/);
  const scan = await call(
    handle,
    { action: "asset-scan", code: label.body.label.value, scanSource: "image", revision: 0 },
    login.cookie,
  );
  assert.equal(scan.status, 200);
  const event = scan.body.snapshot.records.at(-1);
  assert.equal(event.assetId, asset.id);
  assert.equal(event.scanSource, "image");
  const saved = await call(
    handle,
    {
      action: "asset-event",
      assetId: asset.id,
      eventKind: "maintenance",
      note: "Fictional check complete",
      result: "recorded",
      scanId: event.id,
      revision: 1,
    },
    login.cookie,
  );
  assert.equal(saved.status, 200);
  assert.equal(saved.body.snapshot.records.at(-1).scanId, event.id);
});

test("photo attachment is persisted, hashed and confined to the owning practice session", async () => {
  const fixture = fakeDatabase();
  const handle = fixture.handleTrainingSandbox;
  const a = await call(handle, { action: "login", code });
  const b = await call(handle, { action: "login", code });
  const asset = a.body.snapshot.assets[0];
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2qkAAAAASUVORK5CYII=";
  const input = {
    action: "asset-event",
    revision: 0,
    assetId: asset.id,
    eventKind: "check",
    note: "Fictional photo",
    result: "recorded",
    attachment: { mime: "image/png", base64: png },
  };
  const saved = await call(handle, input, a.cookie);
  assert.equal(saved.status, 200);
  const record = saved.body.snapshot.records.at(-1);
  assert.equal(
    record.attachment.sha256,
    createHash("sha256").update(Buffer.from(png, "base64")).digest("hex"),
  );
  assert.equal(fixture.tables.training_sandbox_media.length, 1);
  assert.ok(!JSON.stringify(saved.body).includes(png));
  const loaded = await call(
    handle,
    { action: "media-get", mediaId: record.attachment.id, revision: 1 },
    a.cookie,
  );
  assert.equal(loaded.status, 200);
  assert.equal(loaded.body.media.base64, png);
  assert.equal(
    (
      await call(
        handle,
        { action: "media-get", mediaId: record.attachment.id, revision: 0 },
        b.cookie,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await call(
        handle,
        { ...input, revision: 1, attachment: { mime: "text/html", base64: png } },
        a.cookie,
      )
    ).status,
    400,
  );
  assert.equal((await call(handle, { action: "reset", revision: 1 }, a.cookie)).status, 200);
  assert.equal(fixture.tables.training_sandbox_media.length, 0);
});

test("short video is stored as selected and invalid signatures are rejected", async () => {
  const fixture = fakeDatabase();
  const handle = fixture.handleTrainingSandbox;
  const login = await call(handle, { action: "login", code });
  const clip = (await read("tests/fixtures/training-sandbox-video.base64.txt")).trim();
  const input = {
    action: "asset-event",
    revision: 0,
    assetId: login.body.snapshot.assets[0].id,
    eventKind: "check",
    note: "Fictional video",
    result: "recorded",
    attachment: { mime: "video/webm", base64: clip },
  };
  const saved = await call(handle, input, login.cookie);
  assert.equal(saved.status, 200);
  const record = saved.body.snapshot.records.at(-1);
  assert.equal(record.attachment.mime, "video/webm");
  const fetched = await call(
    handle,
    { action: "media-get", mediaId: record.attachment.id, revision: 1 },
    login.cookie,
  );
  assert.equal(fetched.body.media.base64, clip);
  const invalid = await call(
    handle,
    { ...input, revision: 1, attachment: { mime: "video/mp4", base64: clip } },
    login.cookie,
  );
  assert.equal(invalid.status, 400);
});

test("hosted acceptance runner checks the real handler contract without production credentials", async () => {
  const fixture = fakeDatabase();
  const releaseSha = "a".repeat(40);
  const request = hostedRequest(fixture, releaseSha);
  const report = await verifyHostedTraining({ code, releaseSha, request });
  assert.equal(report.scopes, 64);
  assert.equal(report.checks.length, 9);
  assert.ok(report.checks.includes("same-project-demo-and-practice-entry"));
  assert.ok(report.checks.includes("recipe-allergen-ppds-version-boundary"));
  assert.ok(report.checks.includes("delivery-stock-trace-recall-inspector"));
  assert.ok(report.checks.includes("supervisor-assessment-and-role-boundary"));
  assert.equal(fixture.tables.training_sandbox_sessions.length, 0);
  assert.doesNotMatch(JSON.stringify(report), /test-only-private-code|__Host-haccora-training/);
});

function hostedRequest(fixture, releaseSha, override = {}) {
  const headers = {
    "x-haccora-release": releaseSha,
    "cache-control": "private, no-store",
    "x-robots-tag": "noindex, nofollow",
    "referrer-policy": "no-referrer",
  };
  return async (url, init) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/health.json") {
      return Response.json(
        { status: "ok", service: "haccora-web", release: releaseSha },
        { headers },
      );
    }
    if (["/practice", "/demo", "/training"].includes(pathname)) {
      return new Response(
        override.body?.[pathname] ??
          '<p id="entry-kind">Private demo</p><form id="login-form"></form>simulated operational workspace',
        {
          headers: {
            ...headers,
            "content-type": "text/html; charset=utf-8",
            "content-security-policy": "default-src 'none'; connect-src 'self';",
            ...override.entry,
            ...override.entries?.[pathname],
          },
        },
      );
    }
    assert.equal(pathname, "/api/training-sandbox");
    const response = await fixture.handleTrainingSandbox(new Request(url, init));
    const merged = new Headers(response.headers);
    for (const [name, value] of Object.entries({ ...headers, ...override.api })) {
      merged.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers: merged });
  };
}

test("hosted practice acceptance refuses stale or unsafe entry before sending private code", async () => {
  const releaseSha = "a".repeat(40);
  for (const [entry, reason] of [
    [{ "x-haccora-release": "b".repeat(40) }, /practice entry release/],
    [{ "cache-control": "public, max-age=60" }, /practice entry cache/],
    [{ "x-robots-tag": "index" }, /practice entry robots/],
    [{ "referrer-policy": "unsafe-url" }, /practice entry referrer/],
    [{ "content-security-policy": "connect-src 'self' https://example.test" }, /connection policy/],
  ]) {
    const fixture = fakeDatabase();
    const request = hostedRequest(fixture, releaseSha, { entry });
    await assert.rejects(
      verifyHostedTraining({
        code,
        releaseSha,
        request: (url, init) => {
          assert.notEqual(new URL(url).pathname, "/api/training-sandbox");
          return request(url, init);
        },
      }),
      reason,
    );
    assert.equal(fixture.tables.training_sandbox_sessions.length, 0);
  }
});

test("hosted practice acceptance checks API revision before a private login", async () => {
  const fixture = fakeDatabase();
  const releaseSha = "a".repeat(40);
  const request = hostedRequest(fixture, releaseSha, {
    api: { "x-haccora-release": "b".repeat(40) },
  });
  await assert.rejects(verifyHostedTraining({ code, releaseSha, request }), /practice API release/);
  assert.equal(fixture.tables.training_sandbox_sessions.length, 0);
});

test("both same-project demo aliases must verify before any credential is submitted", async () => {
  const releaseSha = "a".repeat(40);
  for (const pathname of ["/demo", "/training"]) {
    for (const override of [
      { entries: { [pathname]: { "x-haccora-release": "b".repeat(40) } } },
      { entries: { [pathname]: { "referrer-policy": "unsafe-url" } } },
      { body: { [pathname]: '<form id="login-form"></form>Real customer login' } },
    ]) {
      const fixture = fakeDatabase();
      const request = hostedRequest(fixture, releaseSha, override);
      await assert.rejects(
        verifyHostedTraining({
          code,
          releaseSha,
          request: (url, init) => {
            assert.notEqual(new URL(url).pathname, "/api/training-sandbox");
            return request(url, init);
          },
        }),
        /(?:demo|training alias) entry/,
      );
      assert.equal(fixture.tables.training_sandbox_sessions.length, 0);
    }
  }
});
