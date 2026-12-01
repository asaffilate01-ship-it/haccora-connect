import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const source = await readFile(
  new URL("../supabase/functions/_shared/ai-review-output.ts", import.meta.url),
  "utf8",
);
const exports = {};
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
new Function("exports", "require", code)(exports, createRequire(import.meta.url));
const { reviewOutput } = exports;
const run = {
  id: "example",
  status: "completed",
  result: { answer: "Review the records", debug: "internal" },
};

test("AI display response only returns published answer and review metadata", () => {
  const payload = reviewOutput.parse({
    run,
    steps: [
      {
        step_no: 1,
        step_type: "tool",
        status: "completed",
        response: { private: "internal" },
        request: "internal",
      },
      {
        step_no: 2,
        step_type: "final",
        status: "completed",
        response: { summary: "Review the records", trace: "internal" },
      },
    ],
    proposals: [
      {
        id: "p",
        action_key: "review",
        rationale: "Inspect record",
        status: "pending",
        arguments: "internal",
      },
    ],
  });
  assert.equal(payload.run.result, "Review the records");
  assert.equal(payload.steps[1].response, "Review the records");
  assert.equal(Object.hasOwn(payload.steps[0], "response"), false);
  assert.doesNotMatch(JSON.stringify(payload), /internal/);
  for (const extras of [{ steps: [null] }, { proposals: [{ id: "p" }] }, { steps: "invalid" }]) {
    assert.equal(reviewOutput.safeParse({ run, ...extras }).success, false);
  }
});
