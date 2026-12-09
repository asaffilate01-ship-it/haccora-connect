import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { finalVoiceDraft } from "../src/lib/voice-review-draft.ts";

test("voice questions use only final results and preserve the draft limit", () => {
  const result = (text, isFinal = true) => ({ isFinal, 0: { transcript: text } });
  assert.equal(
    finalVoiceDraft([result(" review  training "), result("unfinished", false)]),
    "review training",
  );
  assert.equal(finalVoiceDraft([result("review"), result("certificates")]), "review certificates");
  assert.equal(finalVoiceDraft([result("unfinished", false)]), "");
  assert.equal(finalVoiceDraft([result("a".repeat(3001))]), null);
  assert.equal(finalVoiceDraft([{ isFinal: true }]), null);
  assert.equal(finalVoiceDraft(Array.from({ length: 101 }, () => result("a"))), null);
});

test("voice drafts require an explicit local-only start and never dispatch a review", async () => {
  const component = await readFile(
    new URL("../src/components/VoiceReviewDraft.tsx", import.meta.url),
    "utf8",
  );
  const route = await readFile(
    new URL("../src/routes/app.ai-assistant.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(
    component.indexOf("current.processLocally = true") < component.indexOf("current.start()"),
  );
  assert.match(component, /if \(!\("processLocally" in current\)\)/);
  assert.match(component, /if \(current\.processLocally !== true\)/);
  assert.match(component, /current\.interimResults = false/);
  assert.match(component, /current\.abort\(\)/);
  assert.match(component, /visibilitychange/);
  assert.match(component, /45000/);
  assert.match(component, /recognition\.current !== current/);
  assert.match(component, /onApply\(transcript\)/);
  assert.doesNotMatch(component, /fetch\(|functions\.invoke|MediaRecorder|localStorage/);
  assert.match(
    route,
    /<VoiceReviewDraft[\s\S]*?setQuestion\(text\);[\s\S]*?setConfirmed\(false\);/,
  );
});
