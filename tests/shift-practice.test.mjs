import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initialShift, perform, steps, handover } from "../src/lib/shift-practice.ts";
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
test("guest handover reports unresolved work until verified and never claims dispatch", () => {
  let shift = perform(perform(initialShift, "Staff", 0), "Staff", 1);
  assert.match(handover(shift), /awaiting manager/);
  shift = perform(shift, "Manager", 2);
  assert.match(handover(shift), /follow-up verified/);
  shift = perform(shift, "Chef", 3);
  assert.match(handover(shift), /awaiting approval/);
  shift = perform(shift, "Owner", 4);
  assert.match(handover(shift), /No order sent/);
  assert.match(handover(perform(shift, "Owner", 5)), /Handover complete/);
  assert.ok(readFileSync("mobile/app/index.tsx", "utf8").includes(': "/practice"'));
});
