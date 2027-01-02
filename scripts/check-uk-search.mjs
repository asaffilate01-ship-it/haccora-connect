import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
const read = (path) => readFileSync(path, "utf8");
function head(file, context) {
  const body = read("src/routes/" + file + ".tsx")
    .split("  head: ")[1]
    .split(",\n  component:")[0];
  return runInNewContext("(" + body + ")", context, { timeout: 1000 });
}
const sol = head("solutions.$slug", {});
const catalog = read("src/lib/solution-catalog.ts")
  .split("export const SOLUTIONS = ")[1]
  .split(" as const satisfies")[0];
const entries = runInNewContext("(" + catalog + ")", {}, { timeout: 1000 });
const urls = new Set();
const titles = new Set();
for (const loaderData of entries) {
  const { meta, links, scripts } = sol({ loaderData });
  const canonical = "https://haccora.co.uk/solutions/" + loaderData.slug;
  assert.equal(links[0].href, canonical);
  const schema = JSON.parse(scripts[0].children);
  assert.equal(schema.breadcrumb.itemListElement[1].item, canonical);
  assert.equal(meta.find((m) => m.name === "twitter:title").content, meta[0].title);
  assert.equal(meta[0].title, loaderData.title + " | Haccora");
  assert.equal(meta.find((m) => m.property === "og:url").content, canonical);
  urls.add(canonical);
  titles.add(meta[0].title);
}
assert.equal(urls.size, entries.length);
assert.equal(titles.size, entries.length);
assert.ok(entries.length);
const posts = [...read("src/lib/blog.ts").matchAll(/    slug: "([^"]+)"/g)].map(([, slug]) => ({
  slug,
  title: slug,
}));
assert.ok(posts.length);
const blog = head("blog.index", { posts })();
const list = JSON.parse(blog.scripts[0].children).mainEntity.itemListElement;
assert.deepEqual(
  list.map((e) => e.url),
  posts.map((p) => "https://haccora.co.uk/blog/" + p.slug),
);
assert.equal(blog.meta[0].title, blog.meta.find((m) => m.name === "twitter:title").content);
for (const socialProfiles of [[], [{ href: "https://example.org/verified" }]]) {
  const home = head("index", {
    socialProfiles,
    MARKETING_FAQS: [],
    PUBLIC_CONFIG: { legal: { email: "test@example.org" } },
  })();
  const org = JSON.parse(home.scripts[0].children)["@graph"][0];
  assert.deepEqual(
    org.sameAs,
    socialProfiles.length ? socialProfiles.map((p) => p.href) : undefined,
  );
}
console.log(
  entries.length,
  "solution pages,",
  posts.length,
  "guide links and both social states passed",
);
