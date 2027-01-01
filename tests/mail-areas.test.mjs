import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { brandedMail } from "../supabase/functions/_shared/branded-mail.ts";
import { areaResults, districts } from "../src/lib/areas.ts";
const base = {
  from: "Haccora <info@haccora.co.uk>",
  to: ["person@example.test"],
  subject: "New <record>",
  text: "Hello <img> & team",
  link: "https://app.haccora.co.uk/login?invite=fixture&more=x",
};
test("Branded transactional mail keeps real destinations and escapes untrusted fields", () => {
  const m = brandedMail(base);
  assert.equal(m.from, base.from);
  assert.equal(m.reply_to, "info@haccora.co.uk");
  assert.ok(m.html.includes("Hello &lt;img&gt; &amp; team"));
  assert.ok(m.html.includes("fixture&amp;more"));
  assert.ok(m.text.includes(base.link));
  assert.equal(brandedMail({ ...base, enquiry: true }).reply_to, "hello@haccora.co.uk");
  for (const values of [
    { from: "bad@haccora.co.uk.example" },
    { link: "https://haccora.co.uk.evil.test" },
    { link: "http://haccora.co.uk" },
    { text: "lovable.app" },
  ])
    assert.throws(() => brandedMail({ ...base, ...values }));
});
test("Auth templates have the Haccora identity and retain the correct verification variable", () => {
  const files = readdirSync("supabase/templates");
  assert.equal(files.length, 6);
  for (const name of files) {
    const content = readFileSync("supabase/templates/" + name, "utf8");
    assert.match(content, /info@haccora\.co\.uk/);
    assert.doesNotMatch(content, /lovable/i);
    assert.ok(
      content.includes(name.startsWith("reauth") ? "{{ .Token }}" : "{{ .ConfirmationURL }}"),
    );
  }
});
test("UK directory resolves districts and towns without conflating St Albans and Luton", () => {
  const rows = districts(readFileSync("src/lib/gb-districts.tsv", "utf8"));
  assert.ok(rows.length > 2700);
  for (const row of rows) {
    assert.match(row.code, /^[A-Z]{1,2}\d[\dA-Z]?$/);
    assert.ok(row.places[0]);
    assert.ok(["England", "Scotland", "Wales"].includes(row.nation));
  }
  for (const [input, place] of [
    ["AL1 3JU", "St Albans"],
    ["lu48nu", "Luton"],
    ["EH1", "Edinburgh"],
  ])
    assert.equal(areaResults(rows, input)[0].places[0], place);
  assert.ok(areaResults(rows, "St. Albans").some((x) => x.code === "AL1"));
  assert.equal(areaResults(rows, "BT1 1AA").length, 0);
  assert.equal(areaResults(rows, "").length, 0);
});
