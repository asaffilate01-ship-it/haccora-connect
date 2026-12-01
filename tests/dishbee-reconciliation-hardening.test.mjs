import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Haccora rejects mismatched Dishbee order subject and event key", async () => {
  const source = await read("../src/routes/api/integrations/dishbee.ts");
  assert.match(source, /event.subjectType !== "order"/);
  assert.match(source, /event.subjectId !== parsedOrder.data.orderId/);
  assert.match(source, /event.eventKey !== "haccora-order-handover:" \+ parsedOrder.data.orderId/);
  assert.match(source, /dishbee_order_identity_mismatch/);
  assert.match(source, /DishbeeHandedOver.safeParse\(event.payload\)/);
});

test("reconciliation only queries child evidence for the selected source orders", async () => {
  const source = await read("../src/components/traceability/DishbeeOrderReconciliation.tsx");
  assert.match(source, /const orderIds = importedOrders.map/);
  assert.match(source, /\.in\("order_id", orderIds\)/);
  assert.match(source, /const chunk = lineIds.slice\(start, start \+ 60\)/);
  assert.match(source, /\.in\("order_line_id", chunk\)/);
  assert.match(source, /readEvidencePages<ImportedLine>/);
  assert.match(source, /readEvidencePages<BatchLink>/);
  assert.match(source, /!Number.isSafeInteger\(o.count\)/);
  assert.match(source, /Older orders/);
  assert.match(source, /Newer orders/);
  assert.doesNotMatch(source, /\.limit\(/);
});
