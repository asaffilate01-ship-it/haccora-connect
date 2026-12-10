import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("learning entry points distinguish guided practice and the full application demo", async () => {
  for (const path of [
    "src/routes/index.tsx",
    "src/routes/app.training.tsx",
    "src/routes/app.inductions.tsx",
    "mobile/app/training.tsx",
  ]) {
    const source = await readFile(path, "utf8");
    assert.ok(source.includes("https://haccora.co.uk/practice"), path + ": practice entry");
    assert.ok(source.includes("https://haccora.co.uk/demo"), path + ": full demo entry");
    assert.match(source, /(?:guided|Guided).*practice/i);
    assert.match(source, /demo availability/i);
    assert.doesNotMatch(source, /haccora\.co\.uk\/(?:demo|practice)\?[^"']+/);
  }
});
