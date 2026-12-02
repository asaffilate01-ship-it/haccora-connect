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

test("provider reference metadata only exposes supplied registers and flags unrecognised sources", () => {
  const review = (refs) =>
    reviewOutput.parse({ run, steps: [{ step_no: 1, step_type: "final", source_refs: refs }] })
      .steps[0];
  const mixed = review([
    "haccora:checks",
    "haccora:checks",
    "https://private.example/record",
    "haccora:invented",
  ]);
  assert.deepEqual(mixed.source_refs, ["haccora:checks"]);
  assert.equal(mixed.has_unrecognised_refs, true);
  assert.doesNotMatch(JSON.stringify(mixed), /private.example|invented/);
  for (const refs of [null, [], exports.reviewSourceRefs]) {
    assert.deepEqual(review(refs).source_refs, refs ?? []);
    assert.equal(review(refs).has_unrecognised_refs, false);
  }
  assert.deepEqual(review(["haccora:checks/123"]).source_refs, []);
});
