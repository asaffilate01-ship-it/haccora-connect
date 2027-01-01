import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { posts } from "@/lib/blog";
import { SOLUTIONS } from "@/lib/solution-catalog";

const BASE_URL = "https://haccora.co.uk";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const entries = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/home", changefreq: "monthly", priority: "0.8" },
          { path: "/features", changefreq: "monthly", priority: "0.9" },
          { path: "/pricing", changefreq: "monthly", priority: "0.9" },
          { path: "/contact", changefreq: "monthly", priority: "0.6" },
          { path: "/areas", changefreq: "monthly", priority: "0.8" },
          { path: "/help", changefreq: "weekly", priority: "0.7" },
          { path: "/blog", changefreq: "weekly", priority: "0.8" },

          {
            path: "/free-tools/haccp-plan-template",
            changefreq: "monthly",
            priority: "0.9",
          },
          {
            path: "/industries/restaurants-and-cafes",
            changefreq: "monthly",
            priority: "0.9",
          },
          {
            path: "/industries/takeaways-and-fast-food",
            changefreq: "monthly",
            priority: "0.9",
          },
          { path: "/industries/pubs-and-bars", changefreq: "monthly", priority: "0.9" },
          {
            path: "/industries/care-homes-and-schools",
            changefreq: "monthly",
            priority: "0.9",
          },

          { path: "/compare/haccora-vs-logit", changefreq: "monthly", priority: "0.7" },
          { path: "/compare/haccora-vs-fooddocs", changefreq: "monthly", priority: "0.7" },
          { path: "/legal/privacy", changefreq: "monthly", priority: "0.3" },
          { path: "/legal/terms", changefreq: "monthly", priority: "0.3" },
          { path: "/legal/cookies", changefreq: "monthly", priority: "0.3" },
          { path: "/legal/company-details", changefreq: "monthly", priority: "0.3" },
          { path: "/legal/data-processing", changefreq: "monthly", priority: "0.3" },
          { path: "/legal/accessibility", changefreq: "monthly", priority: "0.3" },
          { path: "/legal/complaints", changefreq: "monthly", priority: "0.3" },
          ...SOLUTIONS.map((solution) => ({
            path: `/solutions/${solution.slug}`,
            changefreq: "monthly",
            priority: "0.7",
          })),
          ...posts.map((post) => ({
            path: `/blog/${encodeURIComponent(post.slug)}`,
            changefreq: "monthly",
            priority: "0.6",
          })),
        ];
        const urls = entries.map((e) =>
          [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            `    <changefreq>${e.changefreq}</changefreq>`,
            `    <priority>${e.priority}</priority>`,
            `  </url>`,
          ].join("\n"),
        );
        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`,
        ].join("\n");
        return new Response(xml, {
          headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
