import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  aiReviewEntries,
  aiReviewPresets,
  parseAiReviewEntry,
} from "../src/lib/ai-review-presets.ts";

test("review entry identifiers select only fixed safe drafts", () => {
  assert.deepEqual(Object.keys(aiReviewEntries).sort(), [
    "allergens",
    "assets",
    "haccp",
    "incident",
    "inspection",
    "purchasing",
    "suppliers",
    "training",
    "waste",
  ]);
  for (const [key, draft] of Object.entries(aiReviewEntries)) {
    assert.equal(parseAiReviewEntry(key), key);
    assert.ok(aiReviewPresets.some((preset) => preset.kind === draft.kind));
    assert.ok(draft.question.length >= 10 && draft.question.length <= 3000);
  }
  for (const value of [undefined, null, [], {}, "constructor", "__proto__", "arbitrary prompt"]) {
    assert.equal(parseAiReviewEntry(value), undefined);
  }
});

test("workflow entry does not automatically confirm or submit an AI review", async () => {
  const source = await readFile(
    new URL("../src/routes/app.ai-assistant.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /entry: parseAiReviewEntry\(search\.entry\)/);
  assert.match(source, /useState<string>\(initialDraft\?\.question \?\? ""\)/);
  assert.match(source, /\[confirmed, setConfirmed\] = useState\(false\)/);
  assert.match(source, /if \(\s*!confirmed \|\|/);
  assert.match(source, /Nothing has been submitted/);
  assert.match(source, /onClick=\{\(\) => void start\(\)\}/);
});

test("operational review cards use fixed drafts and preserve permission and evidence boundaries", async () => {
  const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const card = await read("src/components/GovernedReviewCard.tsx");
  assert.match(card, /user\?\.organizationId/);
  assert.match(card, /user\.serviceStatus !== "active"/);
  assert.match(card, /\["owner", "manager", "chef"\]\.includes\(user\.role\)/);
  assert.match(card, /search=\{\{ entry \}\}/);
  assert.match(card, /not individual\s+records/);
  assert.match(card, /confirm before submitting/);
  assert.doesNotMatch(card, /functions\.invoke|fetch\(/);
  for (const [route, entry] of [
    ["incidents", "incident"],
    ["readiness", "inspection"],
    ["haccp", "haccp"],
    ["ppds", "allergens"],
    ["suppliers", "suppliers"],
    ["purchasing", "purchasing"],
    ["waste", "waste"],
  ]) {
    const source = await read(`src/routes/app.${route}.tsx`);
    assert.ok(source.includes(`<GovernedReviewCard entry="${entry}" />`));
  }
  assert.match(aiReviewEntries.allergens.question, /do not infer ingredient or label contents/);
  assert.match(aiReviewEntries.haccp.question, /Do not set critical limits/);
});
