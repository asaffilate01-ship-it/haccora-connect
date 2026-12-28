import assert from "node:assert/strict";
import test from "node:test";
import { simulation } from "./helpers/checkout-simulation.mjs";

test("owner starts, resumes and changes plans twice on one day", async () => {
  const sim = simulation();
  for (const [plan, n] of [
    ["complete", 1],
    ["complete", 1],
    ["group", 2],
    ["complete", 3],
  ]) {
    const result = await sim.run(plan, { replaceSessionId: sim.history[0]?.id });
    assert.equal(result.clientSecret, "synthetic-" + n, result.error);
    assert.equal(sim.history.filter((s) => s.status === "open").length, 1);
  }
});
test("completion while switching, foreign metadata and lost owner access stop replacement", async () => {
  for (const failure of ["payment", "metadata", "owner", "contract", "timeout", "active"]) {
    const s = simulation();
    await s.run("complete");
    if (failure === "payment")
      s.sessions.expire = () => {
        s.provider.push({ status: "active" });
        return { ...s.history[0], status: "expired" };
      };
    if (failure === "metadata") s.history[0].metadata.organization_id = "foreign";
    if (failure === "owner") s.profile.role = "staff";
    if (failure === "contract") s.contract.contract_mrr_pence = 1841;
    if (failure === "timeout")
      s.sessions.expire = () => {
        throw Error("timeout");
      };
    if (failure === "active") s.provider.push({ status: "active" });
    assert.ok((await s.run("group", { replaceSessionId: s.history[0].id })).error, failure);
    assert.equal(s.history.length, 1);
  }
});
