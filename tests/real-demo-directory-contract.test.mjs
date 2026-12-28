import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("the actual demo shell exposes the same role-filtered tools as production navigation", async () => {
  const shell = await read("src/routes/app.tsx");
  assert.match(shell, /trainingIdentity = onDedicatedTrainingHost\(\)/);
  assert.match(shell, /option\.training && option\.email === user\?\.email\.toLowerCase\(\)/);
  assert.match(shell, /aria-label="Practice modules"/);
  assert.match(shell, /visibleGroups\.map\(\(group\)/);
  assert.match(shell, /data-demo-route=\{item\.to\}/);
  assert.match(shell, /to=\{item\.to as never\}/);
  assert.match(shell, /canAccess\(user\.role, i\.nav, user\.inspectorScopes\)/);
  assert.match(shell, /A visit alone is not proof of completion/);
  const training = await read("src/routes/app.training.tsx");
  assert.match(training, /const demo = onDedicatedTrainingHost\(\)/);
  assert.doesNotMatch(training, /href="https:\/\/haccora\.co\.uk\/(demo|practice)/);
  assert.match(training, /Fictional workspace/);
  const browser = await read("tests/e2e/full-application-demo.spec.ts");
  assert.match(browser, /real workspace route inventory/);
  assert.match(browser, /page\.goto\(origin \+ route\)/);
  assert.match(browser, /not\.toContain\("\/app\/billing"\)/);
});
