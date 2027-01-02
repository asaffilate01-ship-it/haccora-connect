import { PublicHeader, PublicFooter } from "@/components/MarketingShell";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { posts, formatDate } from "@/lib/blog";
import { ArrowRight, Clock } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export const Route = createFileRoute("/blog/")({
  head: () => ({
    meta: [
      { title: "UK Food Safety Guides | HACCP & Kitchen Checks | Haccora" },
      {
        name: "description",
        content:
          "Find practical guides to HACCP plans, cleaning schedules, inspection preparation and allergen records for UK food businesses.",
      },
      {
        property: "og:title",
        content: "UK Food Safety Guides | HACCP & Kitchen Checks | Haccora",
      },
      {
        property: "og:description",
        content:
          "Find practical guides to HACCP plans, cleaning schedules, inspection preparation and allergen records for UK food businesses.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://haccora.co.uk/blog" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:image",
        content: "https://haccora.co.uk/og-haccora-v2.png",
      },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:type", content: "image/png" },
      {
        name: "twitter:title",
        content: "UK Food Safety Guides | HACCP & Kitchen Checks | Haccora",
      },
      {
        name: "twitter:description",
        content:
          "Find practical guides to HACCP plans, cleaning schedules, inspection preparation and allergen records for UK food businesses.",
      },
      {
        name: "twitter:image",
        content: "https://haccora.co.uk/og-haccora-v2.png",
      },
    ],
    links: [{ rel: "canonical", href: "https://haccora.co.uk/blog" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          url: "https://haccora.co.uk/blog",
          name: "UK food safety guides",
          inLanguage: "en-GB",
          mainEntity: {
            "@type": "ItemList",
            itemListElement: posts.map((post, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: post.title,
              url: `https://haccora.co.uk/blog/${encodeURIComponent(post.slug)}`,
            })),
          },
        }).replace(/</g, "\\u003c"),
      },
    ],
  }),
  component: BlogIndex,
});

function BlogIndex() {
  const { t } = useI18n();
  const [featured, ...rest] = posts;

  return (
    <div className="min-h-screen bg-white text-foreground">
      <PublicHeader />
      {/* header */}
      <section className="border-b border-black/10 bg-white">
        <div className="mx-auto max-w-[1400px] px-4 md:px-8 py-16 md:py-24 grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-10 items-end">
          <div>
            <div className="eyebrow">{t("blog.eyebrow") ?? "Insights"}</div>
            <h1 className="mt-4 display-black text-4xl md:text-6xl">
              {t("blog.title") ?? "Haccora Blog"}
            </h1>
            <p className="mt-5 max-w-2xl text-black/60 text-lg">
              {t("blog.subtitle") ??
                "Practical guides on HACCP, inspections and daily operations for UK food businesses."}
            </p>
          </div>
          <nav className="text-sm">
            <Link to="/" className="text-black/60 hover:text-black">
              ← {t("blog.backHome") ?? "Back to home"}
            </Link>
          </nav>
        </div>
      </section>

      {/* featured */}
      <section className="mx-auto max-w-6xl space-y-4 px-5 py-10">
        <h2 id="templates" className="text-2xl font-bold">
          Free printable kitchen records
        </h2>
        <p>Print, save as PDF or download a blank CSV. No sign-up required.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["opening-checklist", "Opening checklist"],
            ["allergen-matrix", "Allergen matrix"],
            ["temperature-logs", "Temperature log"],
          ].map(([slug, label]) => (
            <Link
              className="rounded-xl border p-5 font-bold"
              key={slug}
              to="/solutions/$slug"
              params={{ slug }}
            >
              {label} →
            </Link>
          ))}
        </div>
      </section>
      <section className="bg-white">
        <div className="mx-auto max-w-[1400px] px-4 md:px-8 py-10">
          <Link
            to="/blog/$slug"
            params={{ slug: featured.slug }}
            className="group grid md:grid-cols-2 gap-8 rounded-3xl overflow-hidden border border-black/10 hover:shadow-2xl transition"
          >
            <div className="relative aspect-[16/10] md:aspect-auto overflow-hidden bg-black">
              <img
                src={featured.image}
                alt={featured.imageAlt}
                width={1600}
                height={900}
                className="h-full w-full object-cover group-hover:scale-[1.03] transition duration-500"
              />
              <span className="absolute top-4 left-4 rounded-full bg-[color:var(--color-alert-red)] text-white text-[10px] font-black tracking-widest uppercase px-3 py-1">
                {t("blog.featured") ?? "Featured"}
              </span>
            </div>
            <div className="p-6 md:p-10 flex flex-col justify-center">
              <div className="text-xs font-black uppercase tracking-widest text-[color:var(--color-alert-red)]">
                {featured.category}
              </div>
              <h2 className="mt-3 display-black text-2xl md:text-4xl leading-[1.08] group-hover:text-[color:var(--color-alert-red)] transition">
                {featured.title}
              </h2>
              <p className="mt-4 text-black/60">{featured.excerpt}</p>
              <div className="mt-6 flex items-center gap-4 text-xs text-black/50">
                <span>{formatDate(featured.date)}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={12} /> {featured.readMinutes} {t("blog.min") ?? "min"}
                </span>
                <span>{featured.author}</span>
              </div>
              <span className="mt-6 inline-flex items-center gap-2 font-black text-sm uppercase tracking-widest text-black">
                {t("blog.readMore") ?? "Read article"} <ArrowRight size={16} />
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* grid */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1400px] px-4 md:px-8 pb-24">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rest.map((p) => (
              <Link
                key={p.slug}
                to="/blog/$slug"
                params={{ slug: p.slug }}
                className="group card-polished overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-black">
                  <img
                    src={p.image}
                    alt={p.imageAlt}
                    width={1600}
                    height={900}
                    loading="lazy"
                    className="h-full w-full object-cover group-hover:scale-[1.05] transition duration-500"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <div className="text-[10px] font-black uppercase tracking-widest text-[color:var(--color-alert-red)]">
                    {p.category}
                  </div>
                  <h3 className="mt-2 display-black text-xl leading-tight group-hover:text-[color:var(--color-alert-red)] transition">
                    {p.title}
                  </h3>
                  <p className="mt-3 text-sm text-black/60 line-clamp-3">{p.excerpt}</p>
                  <div className="mt-5 flex items-center justify-between text-xs text-black/50">
                    <span>{formatDate(p.date)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {p.readMinutes} {t("blog.min") ?? "min"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
