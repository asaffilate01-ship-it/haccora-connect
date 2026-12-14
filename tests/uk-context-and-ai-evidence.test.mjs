import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { decodeReportedReviewSteps, resolveReviewDraft } from "../src/lib/ai-review-presets.ts";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const final = {
  step_no: 3,
  step_type: "final",
  status: "completed",
  response: { answer: "Review draft", debug: "not displayed" },
  source_refs: ["haccora:checks", "haccora:checks"],
};

test("review step decoder preserves final evidence and strips debug payloads", () => {
  const steps = decodeReportedReviewSteps([final]);
  assert.equal(steps[0].response, "Review draft");
  assert.deepEqual(steps[0].source_refs, ["haccora:checks"]);
  assert.deepEqual(resolveReviewDraft("Review draft", steps), {
    answer: "Review draft",
    references: ["haccora:checks"],
  });
  assert.equal(
    decodeReportedReviewSteps([{ ...final, step_type: "tool" }])[0].response,
    undefined,
  );
});

test("ambiguous or malformed provider provenance cannot become trusted draft evidence", () => {
  for (const value of [
    null,
    [null],
    [final, final],
    [{ ...final, step_no: 3.1 }],
    [{ ...final, source_refs: { ref: "haccora:checks" } }],
    [{ ...final, source_refs: [42] }],
    [{ ...final, has_unrecognised_refs: "false" }],
    Array.from({ length: 101 }, (_, step_no) => ({ ...final, step_no })),
  ]) {
    assert.throws(() => decodeReportedReviewSteps(value));
  }
  assert.deepEqual(decodeReportedReviewSteps(undefined), []);
});

test("web PWA and native keep active premises visible without widening role access", async () => {
  const web = await read("src/routes/app.tsx");
  const header = web.slice(web.indexOf("{/* Active tenant and location context */}"));
  const block = header.slice(0, header.indexOf("<ExperienceController"));
  assert.match(block, /aria-label="Active workspace"/);
  assert.match(block, /user.organizationName/);
  assert.match(block, /user.locationId \? user.location/);
  assert.doesNotMatch(block, /hidden sm:inline/);
  const native = await read("mobile/app/_layout.tsx");
  assert.match(native, /WorkspaceHeaderTitle/);
  assert.match(native, /context.workspaceReady/);
  assert.match(native, /!context.platformRole/);
  assert.match(native, /context.serviceStatus === "active"/);
  assert.match(native, /Active workspace:/);
  assert.match(native, /<BottomNav \/>/);
});
