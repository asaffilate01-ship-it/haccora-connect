import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { preparePracticeRotation } from "../scripts/prepare-practice-code.mjs";

test("private code preparation generates independent random codes and digest-only guarded SQL", () => {
  const a = preparePracticeRotation();
  const b = preparePracticeRotation();
  assert.match(a.code, /^[a-f0-9]{64}$/);
  assert.notEqual(a.code, b.code);
  const digest = createHash("sha256").update(a.code).digest("hex");
  assert.ok(a.sql.includes(digest));
  assert.ok(!a.sql.includes(a.code));
  assert.match(a.sql, /generation = gen_random_uuid\(\)/);
  assert.match(a.sql, /WHERE singleton = true AND enabled = true/);
  assert.match(a.sql, /NOT EXISTS[\s\S]*expires_at > now\(\)/);
  assert.match(a.sql, /RETURNING singleton/);
});

test("private code preparation refuses noninteractive execution without printing a code", () => {
  const result = spawnSync(process.execPath, ["scripts/prepare-practice-code.mjs"], {
    encoding: "utf8",
    env: { ...process.env, CI: "true" },
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /private interactive terminal/);
  assert.doesNotMatch(result.stderr, /[a-f0-9]{64}/);
});
