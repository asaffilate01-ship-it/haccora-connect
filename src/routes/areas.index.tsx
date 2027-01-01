import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { MarketingShell } from "@/components/MarketingShell";
import { areaResults, districts } from "@/lib/areas";
export const Route = createFileRoute("/areas/")({
  head: () => ({
    meta: [
      { title: "UK food safety software by area | Haccora" },
      {
        name: "description",
        content:
          "Find local food hygiene guidance, digital HACCP records and inspection checklists for cafés, takeaways and restaurants by town or postcode district.",
      },
    ],
    links: [{ rel: "canonical", href: "https://haccora.co.uk/areas" }],
  }),
  component: Directory,
});
function Directory() {
  const [query, setQuery] = useState("");
  const [limit, show] = useState(12);
  const [data, setData] = useState("");
  const [error, fail] = useState(false);
  const rows = useMemo(() => districtsIfReady(data), [data]);
  const found = useMemo(() => areaResults(rows, query), [rows, query]);
  const load = () => {
    if (!data) {
      fail(false);
      void import("@/lib/gb-districts.tsv?raw")
        .then((m) => setData(m.default))
        .catch(() => fail(true));
    }
  };
  return (
    <MarketingShell>
      <div className="mx-auto max-w-5xl px-5 py-12">
        <div className="eyebrow">UK kitchen directory</div>
        <h1 className="display-black my-5 text-4xl md:text-6xl">Find your food safety guide</h1>
        <p className="max-w-2xl text-lg">
          Search Great Britain by town, city or postcode. A full postcode selects its district.
          Check your premises with the council before choosing a guide.
        </p>
        <label className="mt-7 block font-semibold" htmlFor="area-query">
          Town, city or postcode
        </label>
        <input
          type="search"
          id="area-query"
          maxLength={80}
          className="my-3 w-full rounded-xl border border-black/40 p-4 text-lg"
          placeholder="Try St Albans, LU4 or CF10"
          value={query}
          onFocus={load}
          onChange={(e) => {
            setQuery(e.target.value);
            show(12);
            load();
          }}
        />
        <p aria-live="polite">
          {error
            ? "Directory unavailable. Choose a national guide below."
            : query.trim()
              ? !data
                ? "Loading areas…"
                : found.length
                  ? found.length + " district matches"
                  : "No matches. Check your spelling or use a national guide."
              : "Popular districts"}
        </p>
        <div className="my-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(query.trim()
            ? found.slice(0, limit)
            : [
                { code: "AL1", places: ["St Albans"] },
                { code: "LU4", places: ["Luton"] },
                { code: "MK9", places: ["Milton Keynes"] },
                { code: "CF10", places: ["Cardiff"] },
                { code: "EH1", places: ["Edinburgh"] },
                { code: "M1", places: ["Manchester"] },
              ]
          ).map((row) => (
            <Link
              key={row.code + row.places[0]}
              to="/areas/$district"
              params={{ district: row.code.toLowerCase() }}
              className="rounded-xl border bg-white p-4 hover:border-red-600"
            >
              <b>{row.code}</b> · {row.places.slice(0, 3).join(", ")}
            </Link>
          ))}
        </div>
        {found.length > limit && (
          <button className="btn-secondary" onClick={() => show(limit + 24)}>
            Show more districts
          </button>
        )}
        <h2 className="mt-10 text-2xl font-bold">Food hygiene by nation</h2>
        <div className="my-4 flex flex-wrap gap-4">
          {["England", "Scotland", "Wales", "Northern Ireland"].map((n) => (
            <Link
              key={n}
              className="font-bold underline"
              to="/solutions/$slug"
              params={{ slug: "food-hygiene-" + n.toLowerCase().replace(" ", "-") }}
            >
              {n}
            </Link>
          ))}
        </div>
        <p>
          For BT postcodes use the Northern Ireland guide. Results group places by district and do
          not validate individual addresses or identify local offices.
        </p>
        <p className="mt-8 text-xs">
          Contains OS data © Crown copyright and database right 2026. Contains Royal Mail data ©
          Royal Mail copyright and database right 2026. Source: Office for National Statistics
          licensed under the{" "}
          <a
            className="underline"
            href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
          >
            Open Government Licence v.3.0
          </a>
          . ONSPD February 2026 and OS Open Names April 2026 via uk-address-lookup 0.1.0.
        </p>
      </div>
    </MarketingShell>
  );
}
function districtsIfReady(data: string) {
  return data ? districts(data) : [];
}
