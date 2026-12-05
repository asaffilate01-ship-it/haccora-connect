import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("CodeQL initialization and analysis use the same pinned action version", async () => {
  const workflow = await readFile(".github/workflows/codeql.yml", "utf8");
  const init = /uses: github\/codeql-action\/init@([a-f0-9]{40})/.exec(workflow);
  const analyze = /uses: github\/codeql-action\/analyze@([a-f0-9]{40})/.exec(workflow);
  assert.ok(init && analyze);
  assert.equal(init[1], analyze[1]);
});
