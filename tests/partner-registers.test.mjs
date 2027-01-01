import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { subscriptionsFor, allowDelivery } from "../supabase/functions/_shared/dulcis.ts";
import { credentialLink, checkCredential, decodeCredential } from "../mobile/lib/skillfinch.ts";
import { attendanceKey, clockState } from "../mobile/lib/attendance.ts";
import { availableRegisters, partnerSummary } from "../mobile/lib/operations.ts";
import { calibrationResult } from "../mobile/lib/calibration-evidence.ts";
test("mobile and web share the same attendance and evidence rules", () => {
  for (const file of ["skillfinch", "attendance", "calibration-evidence"])
    assert.equal(
      readFileSync("mobile/lib/" + file + ".ts", "utf8"),
      readFileSync("src/lib/" + file + ".ts", "utf8"),
    );
});
test("Dulcis permits only the approved test route and exact event", () => {
  const url = "https://dulciscakes.com/api/public/webhooks/haccora-test/" + crypto.randomUUID();
  const event = "integration.test",
    id = crypto.randomUUID(),
    body = { id, type: event, occurred_at: new Date().toISOString() };
  assert.deepEqual(subscriptionsFor(url, [event]), [event]);
  for (const sub of [[], ["workflow_runs.update"], [event, "corrective_actions.insert"]])
    assert.throws(() => subscriptionsFor(url, sub));
  assert.equal(allowDelivery(url, event, id, body), true);
  for (const value of [
    url + "/",
    url + "?x=1",
    url.replace("https:", "http:"),
    url.replace("dulcis", "www.dulcis"),
  ])
    assert.equal(allowDelivery(value, event, id, body), false);
  for (const change of [
    { name: "extra" },
    { type: "something" },
    { id: "other" },
    { occurred_at: "bad" },
  ])
    assert.equal(allowDelivery(url, event, id, { ...body, ...change }), false);
  assert.equal(allowDelivery(url, "workflow_runs.update", id, body), false);
});
test("SkillFinch sends only the code to the pinned issuer and recognises revocation", async () => {
  const code = "a".repeat(32),
    row = {
      course_title: "Food hygiene",
      issued_at: "2025-01-01T00:00:00Z",
      expires_at: null,
      status: "active",
      certificate_kind: "training_completion",
    };
  const result = await checkCredential(
    code.toUpperCase(),
    "sb_publishable_fixture",
    async (url, opts) => {
      assert.equal(
        url,
        "https://sgjlxpmrswsnciaikzyx.supabase.co/rest/v1/rpc/verify_governed_training_credential",
      );
      assert.deepEqual(JSON.parse(opts.body), { _verification_code: code });
      assert.equal(opts.credentials, "omit");
      return Response.json([row]);
    },
  );
  assert.equal(result.status, "active");
  assert.equal(credentialLink(code), "https://skillfinch.co.uk/verify/" + code);
  assert.equal(credentialLink(code + "/redirect"), null);
  for (const status of ["revoked", "superseded", "expired"])
    assert.equal(decodeCredential([{ ...row, status }]).status, status);
  assert.equal(
    decodeCredential([{ ...row, expires_at: "2025-02-01T00:00:00Z" }]).status,
    "expired",
  );
  for (const data of [
    [],
    [row, row],
    [{ ...row, status: "valid" }],
    [{ ...row, expires_at: "not known" }],
  ])
    assert.throws(() => decodeCredential(data));
  await assert.rejects(checkCredential(code, undefined));
});
test("role visibility and scoped Omniqora history", () => {
  assert.deepEqual(availableRegisters("inspector"), []);
  assert.deepEqual(availableRegisters("staff"), ["calibration", "attendance"]);
  assert.equal(availableRegisters("chef").includes("partners"), false);
  const data = { ok: true, connected: true, countryCode: "GB", mode: "standalone" },
    h = {
      ok: true,
      scope: "actor_visible_organization",
      organizationId: "a",
      requestedBy: "u",
      unresolvedCount: 2,
    };
  assert.match(partnerSummary(data, h, "a", "u"), /2 unresolved/);
  for (const change of [{ organizationId: "b" }, { requestedBy: "v" }, { unresolvedCount: null }])
    assert.throws(() => partnerSummary(data, { ...h, ...change }, "a", "u"));
});
test("attendance blocks ambiguous entries and identifies each clock cycle", () => {
  const r = { id: "a", clock_in: "2026-01-01T09:00:00Z", clock_out: null };
  assert.throws(() => clockState([r, r], []));
  assert.equal(clockState([r], []).open.id, "a");
  assert.equal(clockState([], [{ ...r, clock_out: "2026-01-01T15:00:00Z" }]).previous, "a");
  const key = attendanceKey("u", "s", null);
  assert.equal(key, attendanceKey("u", "s", null));
  assert.notEqual(key, attendanceKey("u", "s", "a"));
  assert.notEqual(key, attendanceKey("u", "other", null));
  assert.equal(calibrationResult("-18", "-19").passed, true);
  assert.equal(calibrationResult("-18", "-19.01").passed, false);
  assert.equal(calibrationResult("", "0"), null);
});
