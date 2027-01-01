import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { MarketingShell } from "@/components/MarketingShell";
import { districts } from "@/lib/areas";
import { getSolution } from "@/lib/solution-catalog";
export const Route = createFileRoute("/areas/$district")({
  loader: async ({ params }) => {
    const { district } = params;
    if (!/^[a-z]{1,2}\d[\da-z]?$/.test(district)) throw notFound();
    const all = districts((await import("@/lib/gb-districts.tsv?raw")).default);
    const rows = all.filter((r) => r.code === district.toUpperCase());
    if (!rows.length) throw notFound();
    const others = [
      ...new Set(
        all
          .filter((r) => r.code !== rows[0].code && r.places.includes(rows[0].places[0]))
          .map((r) => r.code),
      ),
    ].slice(0, 10);
    return { rows, others };
  },
  head: ({ loaderData }) => {
    const first = loaderData?.rows[0];
    if (!first) return {};
    const place = first.places[0] + " " + first.code;
    return {
      meta: [
        { title: "Food hygiene records in " + place + " | Haccora" },
        {
          name: "description",
          content:
            "Choose a food hygiene guide for " +
            place +
            " and organise daily checks, allergen records and inspection evidence.",
        },
        { name: "robots", content: "noindex,follow" },
      ],
      links: [
        { rel: "canonical", href: "https://haccora.co.uk/areas/" + first.code.toLowerCase() },
      ],
    };
  },
  component: Guide,
});
function Guide() {
  const { rows, others } = Route.useLoaderData();
  return (
    <MarketingShell>
      <div className="mx-auto max-w-4xl px-5 py-12">
        <Link to="/areas" className="font-semibold underline">
          ← Find another district
        </Link>
        <h1 className="display-black my-6 text-4xl">
          Food hygiene records for {rows[0].places[0]} · {rows[0].code}
        </h1>
        {rows.length > 1 && (
          <p>This district crosses a border. Choose the country where the kitchen operates.</p>
        )}
        {rows.map((row) => {
          const guide = getSolution("food-hygiene-" + row.nation.toLowerCase())!;
          return (
            <section key={row.nation} className="my-5 rounded-2xl border p-6">
              <h2 className="text-2xl font-bold">{guide.title}</h2>
              <p className="my-4">{guide.description}</p>
              <ol className="mb-6 list-decimal space-y-2 pl-5">
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <Link className="btn-red" to="/solutions/$slug" params={{ slug: guide.slug }}>
                Open {row.nation} worksheet
              </Link>
              <details className="mt-6">
                <summary>
                  Places associated with {row.code} in {row.nation}
                </summary>
                <p>{row.places.join(", ")}</p>
              </details>
            </section>
          );
        })}
        <a className="underline" href="https://www.gov.uk/find-local-council">
          Find your local council
        </a>
        <h2 className="mt-8 text-xl font-bold">Kitchen records</h2>
        <div className="my-4 flex flex-wrap gap-4">
          {["opening-checklist", "allergen-matrix", "temperature-logs", "inspection-readiness"].map(
            (slug) => (
              <Link key={slug} className="underline" to="/solutions/$slug" params={{ slug }}>
                {getSolution(slug)?.title}
              </Link>
            ),
          )}
        </div>
        {others.length > 0 && (
          <p>
            Also listed for {rows[0].places[0]}{" "}
            {others.map((code) => (
              <Link
                key={code}
                className="inline-block p-2 underline"
                to="/areas/$district"
                params={{ district: code.toLowerCase() }}
              >
                {code}
              </Link>
            ))}
          </p>
        )}
        <p className="mt-8 text-xs">
          Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data ©
          Royal Mail copyright and database right 2026. Source: Office for National Statistics
          licensed under the Open Government Licence v.3.0.
        </p>
      </div>
    </MarketingShell>
  );
}
