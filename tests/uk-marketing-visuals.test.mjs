import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");

test("sector artwork is local, original SVG without network resources or scripts", async () => {
  for (const name of ["restaurant", "takeaway", "pub", "catering"]) {
    const source = await read("public/images/sectors/" + name + ".svg");
    assert.match(source, /viewBox="0 0 800 520"/);
    assert.match(source, /<\/svg>/);
    assert.doesNotMatch(source, /<script|<foreignObject|\bhref=|\bon\w+=|<image/i);
    assert.doesNotMatch(source, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  }
});

test("marketing galleries link existing industry pages and use local image dimensions", async () => {
  const [visuals, home, features, shared, restaurants] = await Promise.all([
    read("src/components/marketing/IndustryVisuals.tsx"),
    read("src/routes/index.tsx"),
    read("src/routes/features.tsx"),
    read("src/components/IndustryPage.tsx"),
    read("src/routes/industries.restaurants-and-cafes.tsx"),
  ]);
  for (const slug of [
    "restaurants-and-cafes",
    "takeaways-and-fast-food",
    "pubs-and-bars",
    "care-homes-and-schools",
  ]) {
    assert.ok(visuals.includes('to: "/industries/' + slug + '"'));
  }
  assert.match(home, /<IndustryGallery \/>/);
  assert.match(features, /<WorkflowShowcase \/>/);
  assert.match(shared, /<IndustryVisual slug=\{content\.slug\} \/>/);
  assert.match(restaurants, /<IndustryVisual slug="restaurants-and-cafes" \/>/);
  assert.match(visuals, /width=\{800\}/);
  assert.match(visuals, /height=\{520\}/);
  assert.match(visuals, /loading="lazy"/);
  assert.match(visuals, /search=\{\{ interest: "trial" \}\}/);
  assert.doesNotMatch(visuals, /src="https?:\/\//);
  assert.match(visuals, /Explore features/);
  assert.doesNotMatch(visuals, /access: "demo"/);
});
