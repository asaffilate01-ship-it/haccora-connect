import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("src/lib/haccp-review.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { haccpReviewIssues, haccpPlanSignature } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

const hazard = {
  id: "fixture",
  step: "Cooking",
  hazard: "Surviving pathogens",
  control: "Validated cooking method",
  is_ccp: true,
  critical_limit: "Site-validated limit",
  monitoring: "Measure with calibrated probe",
  corrective_action: "Hold product and investigate",
};

test("HACCP review requires a non-empty plan and complete CCP controls", () => {
  assert.equal(haccpReviewIssues([]).length, 1);
  assert.deepEqual(haccpReviewIssues([hazard]), []);
  for (const key of ["critical_limit", "monitoring", "corrective_action"]) {
    assert.equal(haccpReviewIssues([{ ...hazard, [key]: " " }]).length, 1);
  }
  assert.equal(haccpReviewIssues([{ ...hazard, hazard: "" }]).length, 1);
});

test("snapshot comparison ignores ordering but detects changed hazard content", () => {
  const other = { ...hazard, id: "other", step: "Receiving" };
  assert.equal(haccpPlanSignature([hazard, other]), haccpPlanSignature([other, hazard]));
  assert.notEqual(
    haccpPlanSignature([hazard]),
    haccpPlanSignature([{ ...hazard, monitoring: "Changed method" }]),
  );
});

test("web plan review uses site scope, complete results and explicit approval permission", async () => {
  const page = await read("src/routes/app.haccp.tsx");
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /result.count !== result.data.length/);
  assert.match(page, /can\(user.role, "haccp.approvePlan", user.actionPermissions\)/);
  assert.match(page, /haccpPlanSignature\(current\) !== haccpPlanSignature\(rows\)/);
  assert.match(page, /No version can be submitted/);
  assert.match(page, /result.status !== \(approve \? "approved" : "in_review"\)/);
});
