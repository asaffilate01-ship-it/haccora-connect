import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../mobile/app/training.tsx", import.meta.url), "utf8");

test("native training queue derives review counts from current visible evidence", () => {
  assert.match(source, /status === "ready" \? \(data\?\.records \?\? \[\]\) : \[\]/);
  assert.match(source, /visibleRecords\.filter\(/);
  assert.match(source, /trainingCertificateState\(record, today, horizon\)/);
  assert.match(source, /recordFilter === "review" \? reviewRecords : visibleRecords/);
  assert.match(source, /filteredRecords\.map\(/);
  assert.match(source, /Check the full register for completeness/);
});

test("native training queue retains tenant and role boundaries and accessible layout", () => {
  assert.match(source, /\.eq\("organization_id", organizationId\)/);
  assert.match(source, /manager \? query : query\.eq\("user_id", userId\)/);
  assert.match(source, /accessibilityState=\{\{ selected: active \}\}/);
  assert.match(source, /page: \{ \.\.\.screen, gap: 12 \}/);
  assert.match(source, /minHeight: 44/);
});
