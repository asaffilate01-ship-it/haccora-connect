import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { MarketingShell } from "@/components/MarketingShell";
import { getSolution, SOLUTIONS, worksheetCsv } from "@/lib/solution-catalog";
import { ArrowRight, Download } from "lucide-react";

export const Route = createFileRoute("/solutions/$slug")({
  loader: ({ params }) => {
    const solution = getSolution(params.slug);
    if (!solution) throw notFound();
    return solution;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const title = `${loaderData.title} | Haccora`;
    const url = `https://haccora.co.uk/solutions/${loaderData.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: loaderData.description },
        { property: "og:title", content: title },
        { property: "og:description", content: loaderData.description },
        { property: "og:url", content: url },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: loaderData.description },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: loaderData.title,
            description: loaderData.description,
            url,
            inLanguage: "en-GB",
            isPartOf: { "@id": "https://haccora.co.uk/#website" },
            breadcrumb: {
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: "Haccora",
                  item: "https://haccora.co.uk/",
                },
                { "@type": "ListItem", position: 2, name: loaderData.title, item: url },
              ],
            },
          }).replace(/</g, "\\u003c"),
        },
      ],
    };
  },
  component: SolutionPage,
});

function SolutionPage() {
  const solution = Route.useLoaderData();
  const [download, setDownload] = useState("");
  const official = solution.slug.endsWith("scotland")
    ? "https://www.foodstandards.gov.scot/business-guidance/running-a-food-business/hygiene-ratings-and-awards/fhis-business-safeguards"
    : solution.slug.endsWith("northern-ireland")
      ? "https://www.gov.uk/government/publications/safe-catering"
      : solution.slug.includes("ppds")
        ? "https://www.gov.uk/government/publications/introduction-to-allergen-labelling-for-ppds-food"
        : solution.slug.includes("sfbb")
          ? "https://www.gov.uk/government/publications/safer-food-better-business-sfbb/safer-food-better-business-sfbb"
          : "https://www.gov.uk/government/publications/food-hygiene-rating-scheme";
  return (
    <MarketingShell>
      <style>{`@media print{@page{size:A4 landscape;margin:12mm}body *{visibility:hidden}#paper,#paper *{visibility:visible}#paper{display:block!important;position:absolute;inset:0;color:black;background:white}#paper td,#paper th{border:1px solid #666;padding:6px;height:9mm}body:has(#paper) *:not(:has(#paper)):not(#paper):not(#paper *){display:none!important}}`}</style>
      <div id="paper" className="hidden">
        <p className="text-2xl font-bold">Haccora · {solution.title}</p>
        <p className="my-4">
          Premises __________________________ Shift ______________ Date ______________ Responsible
          person ____________________
        </p>
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr>
              {solution.fields.map((field) => (
                <th key={field}>{field}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 11 }, (_, i) => (
              <tr key={i}>
                {solution.fields.map((field) => (
                  <td key={field}></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm">{solution.caveat}</p>
      </div>
      <section className="border-b border-black/10 bg-[#f7f7f8]">
        <div className="mx-auto max-w-5xl px-4 py-14 md:px-8 md:py-20">
          <p className="text-sm font-semibold text-muted-foreground">{solution.audience}</p>
          <h1 className="mt-3 display-black text-4xl md:text-6xl">{solution.title}</h1>
          <p className="mt-5 max-w-3xl text-lg text-black/70">{solution.description}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/contact" search={{ interest: solution.slug }} className="btn-red min-h-12">
              Discuss your premises <ArrowRight size={16} />
            </Link>
            <Link to="/features" className="btn-secondary min-h-12">
              Explore features
            </Link>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-4 py-10 md:px-8">
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="display-black text-2xl">Plan your workflow</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-5 leading-relaxed">
              {solution.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
          <article className="rounded-2xl border border-black/10 p-5">
            <h2 className="display-black text-2xl">Blank review worksheet</h2>
            <p className="mt-2 text-sm text-black/70">
              Download the editable CSV template. No registration, credentials or business data are
              required.
            </p>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
              {solution.fields.map((field) => (
                <li key={field}>{field}</li>
              ))}
            </ul>
            <a
              className="btn-secondary mt-5 inline-flex min-h-12 items-center gap-2"
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(worksheetCsv(solution))}`}
              onClick={() => setDownload(solution.slug)}
              download={`haccora-${solution.slug}-worksheet.csv`}
            >
              <Download size={17} /> Download CSV
            </a>
            {["opening-checklist", "temperature-logs", "allergen-matrix"].includes(
              solution.slug,
            ) && (
              <a
                className="btn-secondary ml-2 mt-3 inline-flex min-h-12 items-center gap-2"
                href={`/downloads/haccora-${solution.slug}.pdf`}
                download
                onClick={() => setDownload(solution.slug)}
              >
                <Download size={17} />
                Download PDF
              </a>
            )}
            <button
              className="btn-secondary ml-2 mt-3 min-h-12"
              onClick={() => {
                setDownload(solution.slug);
                window.print();
              }}
            >
              Print worksheet
            </button>
          </article>
        </div>
        <p className="mt-6 rounded-xl border border-black/10 bg-[#f7f7f8] p-4 text-sm">
          {solution.caveat}{" "}
          <a className="underline" href={official}>
            Read the official guidance
          </a>
          . For official guidance, consult the{" "}
          <a className="underline" href="https://www.food.gov.uk/">
            Food Standards Agency
          </a>{" "}
          or{" "}
          <a className="underline" href="https://www.foodstandards.gov.scot/">
            Food Standards Scotland
          </a>{" "}
          as appropriate.
        </p>
      </section>
      <section className="mx-auto max-w-5xl px-4 py-8 md:px-8">
        <div className="rounded-xl border border-black/10 p-5 space-y-3">
          <div className="space-y-3 border-b pb-6">
            <h2 className="text-2xl font-bold">
              {download === solution.slug
                ? "Keep the next record in Haccora"
                : "Ready to move from paper?"}
            </h2>
            <p>
              Essentials starts at £9.99 a month + VAT. Trial applications are reviewed before
              access is granted.
            </p>
            <Link className="btn-red min-h-12" to="/contact" search={{ interest: "trial" }}>
              Request a two-month trial
            </Link>
          </div>
          <h2 className="display-black text-xl">Supply or integrate with Haccora</h2>
          <p className="text-sm text-black/70">
            Discuss supplier evidence, kitchen systems or a controlled integration pilot with our
            team.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/contact"
              search={{ interest: "supplier-partner" }}
              className="btn-secondary min-h-12"
            >
              Supplier enquiry
            </Link>
            <Link
              to="/contact"
              search={{ interest: "integration-partner" }}
              className="btn-secondary min-h-12"
            >
              Integration enquiry
            </Link>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-4 pb-12 md:px-8">
        <h2 className="display-black text-2xl">Related operational guides</h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
          {SOLUTIONS.filter((item) => item.slug !== solution.slug).map((item) => (
            <Link
              key={item.slug}
              to="/solutions/$slug"
              params={{ slug: item.slug }}
              className="rounded-lg border p-3 text-sm font-semibold hover:bg-secondary"
            >
              {item.title}
            </Link>
          ))}
        </div>
      </section>
    </MarketingShell>
  );
}
