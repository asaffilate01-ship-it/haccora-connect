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

test("first-week setup content matches the web and native targets exist", () => {
  assert.equal(
    readFileSync("mobile/lib/first-week.ts", "utf8"),
    readFileSync("src/lib/first-week.ts", "utf8"),
  );
  const guide = readFileSync("mobile/app/first-week.tsx", "utf8");
  for (const path of [
    "workspaces",
    "assets",
    "temperature",
    "cleaning",
    "suppliers",
    "actions",
    "inspection-readiness",
  ]) {
    assert.ok(guide.includes('"/' + path + '"'));
    assert.ok(
      readFileSync("mobile/app/" + path + (path === "assets" ? "/index" : "") + ".tsx", "utf8")
        .length > 0,
    );
  }
});
