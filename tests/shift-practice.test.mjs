import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initialShift, perform, steps } from "../src/lib/shift-practice.ts";
test("four practice roles share a resettable, ordered fictional workflow", () => {
  assert.equal(
    readFileSync("src/lib/shift-practice.ts", "utf8"),
    readFileSync("mobile/lib/shift-practice.ts", "utf8"),
  );
  let s = initialShift;
  assert.equal(perform(s, "Owner", 5), s);
  for (const [i, role] of ["Staff", "Staff", "Manager", "Chef", "Owner", "Manager"].entries()) {
    if (i > 1) assert.equal(perform(s, "Staff", i), s);
    s = perform(s, role, i);
    assert.equal(steps(s).filter(Boolean).length, i + 1);
    assert.equal(perform(s, role, i), s);
  }
  assert.equal(initialShift.handover, false);
  for (const path of ["mobile/app/practice.tsx", "src/components/ShiftPractice.tsx"])
    assert.doesNotMatch(
      readFileSync(path, "utf8"),
      /supabase|fetch\(|localStorage|AsyncStorage|\.rpc\(/i,
    );
});
