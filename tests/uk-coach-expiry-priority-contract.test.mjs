import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const web = await readFile(new URL("../src/routes/app.coach.tsx", import.meta.url), "utf8");
const native = await readFile(new URL("../mobile/app/coach.tsx", import.meta.url), "utf8");

test("both coaches query separate past and upcoming certificate expiry buckets", () => {
  for (const source of [web, native]) {
    assert.match(source, /const loadTraining = \(expired: boolean\)/);
    assert.match(source, /\.lt\("certificate_valid_to",/);
    assert.match(source, /\.gte\("certificate_valid_to",/);
    assert.match(source, /\.lte\("certificate_valid_to", thirtyDays\)/);
    assert.match(source, /loadTraining\(false\)/);
    assert.match(source, /loadTraining\(true\)/);
    assert.match(source, /with passed expiry dates/);
    assert.match(source, /priority: 90/);
    assert.match(source, /Check renewal or replacement evidence/);
  }
});

test("failed past-expiry evidence cannot become a reassuring zero", () => {
  assert.match(web, /methods, training, expired\]/);
  assert.match(web, /result\.error \|\| result\.count === null/);
  assert.match(native, /expired\.error \|\|/);
  assert.match(native, /expired\.count === null/);
});
