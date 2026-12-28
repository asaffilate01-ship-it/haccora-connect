import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { command, verifiedForm, twiml } from "../supabase/functions/_shared/wa-supplier.ts";
test("incoming WhatsApp signs every field at the configured URL", async () => {
  const url = "https://example.test/functions/v1/whatsapp-supplier",
    key = "test-only";
  const sig = createHmac("sha1", key)
    .update(url + "BodyACKFromwhatsapp:+447700900111Otherabc")
    .digest("base64");
  const raw = "Other=abc&From=whatsapp%3A%2B447700900111&Body=ACK";
  assert.equal((await verifiedForm(raw, url, key, sig)).get("Body"), "ACK");
  for (const change of [raw + "&Body=ACK", raw.replace("abc", "def"), raw.replace("ACK", "STOP")])
    assert.equal(await verifiedForm(change, url, key, sig), null);
  assert.equal(await verifiedForm(raw, url + "/", key, sig), null);
  assert.equal(await verifiedForm(raw, url, key, ""), null);
});
test("only explicit replies select an order and XML cannot introduce another message", () => {
  const code = "aa000000-0000-0000-0000-000000000001";
  for (const action of ["ORDER", "ACK", "DECLINE"])
    assert.deepEqual(command(action.toLowerCase() + " " + code), { action, code });
  assert.equal(command("stop").action, "STOP");
  assert.equal(command("ORDER " + code + " please"), null);
  assert.equal(twiml(null), "<Response></Response>");
  assert.equal(
    twiml("a&<Message>"),
    "<Response><Message>a&amp;&lt;Message&gt;</Message></Response>",
  );
});
