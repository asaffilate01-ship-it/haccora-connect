import test from "node:test";
import assert from "node:assert/strict";
import { replayDecision } from "../src/lib/dishbee-receipt.ts";
import { toggleSign, readingState } from "../mobile/lib/evidence-input.ts";
import { pilotReviewText } from "../src/lib/partner-pilots.ts";

test("freezer entry and configured range boundaries", () => {
  assert.equal(toggleSign(""), "-");
  assert.equal(toggleSign("-18"), "18");
  assert.equal(readingState("-18,5", "-21", "-18"), "inside");
  assert.equal(readingState("-18", "-21", "-18"), "inside");
  assert.equal(readingState("-17", "-21", "-18"), "outside");
  assert.equal(readingState("", "0", "7"), "reading");
  assert.equal(readingState("4", "7", "0"), "limits");
});
const event = { eventType: "a", subjectId: "x", subjectType: "u", payload: { a: 2, b: [3, 4] } };
const row = {
  event_type: "a",
  subject_id: "x",
  subject_type: "u",
  payload: { b: [3, 4], a: 2 },
  haccora_location_id: "site",
  target_id: "1",
  target_table: "records",
  status: "processed",
};
test("only identical mapped receipts with a target acknowledge replays", () => {
  assert.equal(replayDecision(row, event, "site"), "duplicate");
  assert.equal(replayDecision(row, event, "other"), "conflict");
  for (const patch of [
    { subjectId: "y" },
    { subjectType: "z" },
    { eventType: "v" },
    { payload: { a: 2, b: [4, 3] } },
  ])
    assert.equal(replayDecision(row, { ...event, ...patch }, "site"), "conflict");
  for (const patch of [
    { target_id: null },
    { status: "received" },
    { status: "ignored" },
    { status: "failed" },
  ])
    assert.equal(replayDecision({ ...row, ...patch }, event, "site"), "unconfirmed");
  assert.equal(
    replayDecision(
      { ...row, status: "failed", target_id: null, target_table: null },
      event,
      "site",
    ),
    "retry",
  );
});
test("training and supplier pilots do not inherit a Dishbee connection", () => {
  for (const name of ["skillfinch", "dulcis"])
    assert.doesNotMatch(pilotReviewText(name, "Kitchen", "live mapping"), /live mapping/);
});
