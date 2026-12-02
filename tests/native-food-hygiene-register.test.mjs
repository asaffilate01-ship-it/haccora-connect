import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const source = await read("mobile/lib/food-hygiene-register.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { parseHygieneRegister, validTrainingDate } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

const member = {
  id: "member-a",
  name: "Test staff",
  role: "staff",
  status: "missing",
  qualification: null,
};
const payload = {
  organization_id: "org-a",
  day: "2026-12-02",
  can_verify: false,
  members: [member],
  sources: [{ id: "private-source" }],
};

test("native register rejects other companies, invalid states and unexpected team disclosure", () => {
  assert.equal(parseHygieneRegister(payload, "org-a").members[0].status, "missing");
  assert.throws(() => parseHygieneRegister(payload, "org-b"));
  assert.throws(() =>
    parseHygieneRegister({ ...payload, members: [member, { ...member, id: "member-b" }] }, "org-a"),
  );
  assert.throws(() =>
    parseHygieneRegister({ ...payload, members: [{ ...member, status: "current" }] }, "org-a"),
  );
  assert.equal(parseHygieneRegister(payload, "org-a").sources, undefined);
  assert.equal(validTrainingDate("2026-02-30"), false);
  assert.equal(validTrainingDate("2028-02-29"), true);
});

test("qualification projection preserves separate expiry and renewal dates", () => {
  const current = {
    ...member,
    status: "due_soon",
    qualification: {
      level: 2,
      title: "Food safety",
      provider_expires_on: null,
      renewal_due_on: "2026-12-15",
    },
  };
  const register = parseHygieneRegister({ ...payload, members: [current] }, "org-a");
  assert.equal(register.members[0].qualification.provider_expires_on, null);
  assert.equal(register.members[0].qualification.renewal_due_on, "2026-12-15");
});

test("native training uses authorised qualification RPC and does not self-verify new records", async () => {
  const page = await read("mobile/app/training.tsx");
  assert.match(page, /get_my_food_hygiene_register/);
  assert.match(page, /parseHygieneRegister\(qualification.data, organizationId\)/);
  assert.match(page, /useFocusedEvidence\(load\)/);
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /actionPermissions.includes\("records.signOff"\)/);
  assert.match(page, /Awaiting review/);
  assert.doesNotMatch(page, /verified_at: manager/);
  assert.equal(
    await read("mobile/lib/training-evidence.ts"),
    await read("src/lib/training-evidence.ts"),
  );
});
