import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("public and staff screens keep private demonstrations out of operational navigation", async () => {
  for (const path of [
    "src/routes/index.tsx",
    "src/routes/app.training.tsx",
    "src/routes/app.inductions.tsx",
    "mobile/app/training.tsx",
  ]) {
    const source = await readFile(path, "utf8");
    assert.doesNotMatch(
      source,
      /haccora\.co\.uk\/(?:practice|demo)|Interactive demo|Guided training practice/i,
      path,
    );
    if (path.includes("app.training")) assert.match(source, /FoodHygieneRegister/);
    if (path.includes("inductions")) assert.match(source, /Staff induction/);
    if (path.includes("mobile")) assert.match(source, /training evidence/i);
  }
});
