import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("learning routes open fictional practice without forwarding real account data", async () => {
  for (const path of [
    "src/routes/app.training.tsx",
    "src/routes/app.inductions.tsx",
    "mobile/app/training.tsx",
  ]) {
    const source = await readFile(path, "utf8");
    assert.ok(source.includes("https://haccora.co.uk/training?lesson=training"));
    assert.doesNotMatch(
      source,
      /haccora\.co\.uk\/training\?[^"']*(?:user_id|token|organization_id)=/,
    );
  }
  const home = await readFile("src/routes/index.tsx", "utf8");
  assert.match(home, /href="https:\/\/haccora.co.uk\/training"/);
  assert.match(home, /Interactive training demo/);
});
