import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { comparison, kitchenText } from "../src/lib/kitchens.ts";
test("owner comparison validates both clients and never turns absent evidence into success", () => {
  assert.equal(
    readFileSync("mobile/lib/kitchens.ts", "utf8"),
    readFileSync("src/lib/kitchens.ts", "utf8"),
  );
  const site = { id: "a", name: "Kitchen A", checks: 0, done: 0, issues: 1, orders: 0 };
  const data = {
    org: "org",
    actor: "me",
    day: "2026-12-28",
    asOf: "2026-12-28T00:00:00Z",
    sites: [site],
  };
  assert.match(kitchenText(comparison(data, "org", "me").sites[0]), /No checks recorded/);
  for (const change of [
    { org: "wrong" },
    { actor: "other" },
    { sites: [site, site] },
    { sites: [{ ...site, done: 1 }] },
    { sites: [{ ...site, issues: null }] },
    { sites: null },
    { asOf: "invalid" },
  ])
    assert.throws(() => comparison({ ...data, ...change }, "org", "me"));
});
