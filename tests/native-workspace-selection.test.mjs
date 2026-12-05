import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const source = await read("mobile/lib/workspace-selection.ts");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { decodeWorkspaceChoices, sameWorkspace, confirmedWorkspace } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled).toString("base64")
);
const choice = {
  organization_id: "d1000000-0000-4000-8000-000001000001",
  organization_name: "Example training business",
  location_id: "d1000000-0000-4000-8000-000001000100",
  location_name: "First kitchen",
  role: "manager",
};

test("workspace choices reject malformed, duplicate and privileged role responses", () => {
  assert.deepEqual(decodeWorkspaceChoices([choice]), [choice]);
  for (const invalid of [
    null,
    [null],
    [choice, choice],
    [{ ...choice, location_id: "bad" }],
    [{ ...choice, role: "platform_owner" }],
    [{ ...choice, role: "inspector" }],
  ]) {
    assert.throws(() => decodeWorkspaceChoices(invalid));
  }
  assert.equal(sameWorkspace({ ...choice, location_id: "different" }, choice), false);
  const context = { ...choice, membership_status: "active", service_status: "active" };
  assert.equal(confirmedWorkspace(context, choice), true);
  assert.equal(confirmedWorkspace({ ...context, role: "staff" }, choice), false);
  assert.equal(confirmedWorkspace({ ...context, service_status: "frozen" }, choice), false);
});

test("native selection uses guarded RPC, live confirmation and serialised queue operations", async () => {
  const [session, queue, more, layout, picker, nav] = await Promise.all([
    read("mobile/lib/session.tsx"),
    read("mobile/lib/offline-queue.ts"),
    read("mobile/app/more.tsx"),
    read("mobile/app/_layout.tsx"),
    read("mobile/app/workspaces.tsx"),
    read("mobile/components/bottom-nav.tsx"),
  ]);
  assert.match(session, /withWorkspaceTransition\(async/);
  assert.match(session, /rpc\("get_my_workspace_choices"\)/);
  assert.match(session, /rpc\("select_my_workspace"/);
  assert.match(session, /await AsyncStorage.removeItem\(workspaceCacheKey\(actor\)\)/);
  assert.match(session, /confirmedWorkspace\(data, expected\)/);
  assert.match(session, /if \(expected\) throw new Error/);
  assert.match(queue, /workspace.location_id !== job.payload.location_id/);
  assert.match(queue, /return withQueueLock\(work\)/);
  assert.match(more, /Switch company or premises/);
  assert.match(layout, /name="workspaces"/);
  assert.match(picker, /await switchWorkspace\(choice\)/);
  assert.match(nav, /if \(loading \|\| !workspaceReady\) return null/);
});
