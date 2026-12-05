import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const compiled = ts.transpileModule(await read("mobile/lib/business-network.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { decodeBusinessNetwork, networkTotals } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled).toString("base64")
);
const fixture = () => ({
  organization_id: "hq",
  day: "2026-12-05",
  as_of: "2026-12-05T12:00:00Z",
  branches: [
    {
      id: "branch",
      name: "Own kitchen",
      open_checks: 1,
      temperature_exceptions: 2,
      open_actions: 3,
    },
  ],
  franchisees: [
    {
      id: "link",
      name: "Independent partner",
      mode: "independent",
      service_status: "active",
      active_premises: 2,
      open_actions: 4,
    },
    {
      id: "unavailable",
      name: "Unavailable partner",
      mode: "managed",
      service_status: "unavailable",
      active_premises: null,
      open_actions: null,
    },
  ],
  headquarters: null,
  invites: [{ id: "invite", code: "must-not-be-retained" }],
});

test("native network shows known counts without pretending unavailable sites are zero", () => {
  const decoded = decodeBusinessNetwork(fixture(), "hq");
  assert.deepEqual(networkTotals(decoded), {
    ownPremises: 1,
    linkedPremises: 2,
    visiblePremises: 3,
    unavailable: 1,
    ownOpenActions: 3,
    linkedOpenActions: 4,
  });
  assert.equal(decoded.franchisees[1].activePremises, null);
  assert.equal(decoded.pendingInvitations, 1);
  assert.doesNotMatch(JSON.stringify(decoded), /must-not-be-retained/);
});

test("native network rejects foreign, malformed and duplicate summaries", () => {
  assert.throws(() => decodeBusinessNetwork(fixture(), "different"));
  const bad = fixture();
  bad.branches[0].open_actions = null;
  assert.throws(() => decodeBusinessNetwork(bad, "hq"));
  const duplicate = fixture();
  duplicate.branches.push(duplicate.branches[0]);
  assert.throws(() => decodeBusinessNetwork(duplicate, "hq"));
  const leaked = fixture();
  leaked.franchisees[1].active_premises = 5;
  assert.throws(() => decodeBusinessNetwork(leaked, "hq"));
});

test("native network is reachable by owners and reads only the guarded summary", async () => {
  const [screen, more, layout] = await Promise.all([
    read("mobile/app/business-network.tsx"),
    read("mobile/app/more.tsx"),
    read("mobile/app/_layout.tsx"),
  ]);
  assert.match(more, /\["Business network", "\/business-network", \["owner"\], Building2\]/);
  assert.match(layout, /name="business-network"/);
  assert.match(screen, /role !== "owner"/);
  assert.match(screen, /supabase\.rpc\("get_my_business_network"\)/);
  assert.match(screen, /decodeBusinessNetwork\(data, organizationId\)/);
  assert.match(screen, /auth\.data\.session\?\.user.id !== userId/);
  assert.match(screen, /useFocusedEvidence\(load\)/);
  assert.doesNotMatch(screen, /\.from\(|create_franchise_invite|revoke_franchise_link|\.insert\(/);
});

test("native network screen formatting diagnostic", async () => {
  const prettier = await import("prettier");
  const path = "mobile/app/business-network.tsx";
  const source = await read(path);
  const config = await prettier.resolveConfig(path);
  const formatted = await prettier.format(source, { ...config, filepath: path });
  if (formatted !== source) {
    const actual = source.split("\n");
    const expected = formatted.split("\n");
    const index = actual.findIndex((line, index) => line !== expected[index]);
    console.log("FORMAT_EXPECTED_START\n" + formatted + "FORMAT_EXPECTED_END");
    assert.fail("First formatting difference at line " + (index + 1));
  }
});
