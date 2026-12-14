import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { confirmedWorkspace, decodeWorkspaceChoices } from "../src/lib/workspace-selection.ts";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const choice = {
  organization_id: "d1000000-0000-4000-8000-000001000001",
  organization_name: "Example business",
  location_id: "d1000000-0000-4000-8000-000001000100",
  location_name: "Kitchen A",
  role: "manager",
};

test("web and native use the same verified role and premises response contract", () => {
  const [target] = decodeWorkspaceChoices([choice]);
  assert.deepEqual(target, choice);
  const context = { ...choice, membership_status: "active", service_status: "active" };
  assert.equal(confirmedWorkspace(context, target), true);
  for (const mismatch of [
    { ...context, organization_id: "other" },
    { ...context, location_id: "other" },
    { ...context, role: "owner" },
    { ...context, membership_status: "revoked" },
    { ...context, service_status: "frozen" },
  ]) {
    assert.equal(confirmedWorkspace(mismatch, target), false);
  }
  assert.throws(() => decodeWorkspaceChoices([choice, choice]));
});

test("web switcher rechecks account, available choices and persisted workspace", async () => {
  const source = await read("src/components/WorkspaceSwitcher.tsx");
  const start = source.indexOf("const choose =");
  const end = source.indexOf("\n  return (", start);
  assert.ok(start >= 0 && end > start);
  const choose = source.slice(start, end);
  const selection = choose.indexOf('rpc("select_my_workspace"');
  const context = choose.indexOf('rpc("get_my_context"');
  assert.ok(selection > 0 && context > selection);
  const available = choose.indexOf('rpc("get_my_workspace_choices"');
  assert.ok(available > 0 && available < selection);
  assert.ok(choose.indexOf("await checkActor()") < selection);
  assert.ok(choose.indexOf("confirmedWorkspace(context.data, target)") > context);
  assert.match(choose, /target.role !== choice.role/);
  assert.match(source, /user.platformRole/);
});

test("an ambiguous switch cannot dismiss recovery or submit another switch", async () => {
  const source = await read("src/components/WorkspaceSwitcher.tsx");
  assert.match(source, /selectionAttempted = true/);
  assert.match(source, /setReloadRequired\(true\)/);
  assert.match(source, /if \(!busy && !reloadRequired\)/);
  assert.match(source, /if \(busy \|\| reloadRequired\) event.preventDefault\(\)/);
  assert.match(source, /disabled=\{busy \|\| reloadRequired \|\| active\}/);
  assert.match(source, /Reload workspace/);
  assert.match(source, /window.location.assign\("\/app"\)/);
});

test("web and native workspace contracts remain identical without importing Expo into web", async () => {
  const [web, native, switcher] = await Promise.all([
    read("src/lib/workspace-selection.ts"),
    read("mobile/lib/workspace-selection.ts"),
    read("src/components/WorkspaceSwitcher.tsx"),
  ]);
  assert.equal(web, native);
  assert.match(switcher, /@\/lib\/workspace-selection/);
  assert.doesNotMatch(switcher, /\.\.\/.*mobile\//);
});
