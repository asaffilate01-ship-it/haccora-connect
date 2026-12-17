import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { SOLUTIONS } from "@/lib/solution-catalog";

export function SolutionDirectory() {
  return (
    <section className="mx-auto max-w-[1400px] px-4 py-12 md:px-8" id="operational-guides">
      <h2 className="display-black text-3xl">Operational guides and free worksheets</h2>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Explore how Haccora supports different kitchen and supplier workflows. Download a blank
        worksheet to plan your own records.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SOLUTIONS.map((solution) => (
          <Link
            key={solution.slug}
            to="/solutions/$slug"
            params={{ slug: solution.slug }}
            className="group flex min-h-24 items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-foreground"
          >
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{solution.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{solution.audience}</p>
            </div>
            <ArrowRight className="shrink-0" size={16} />
          </Link>
        ))}
      </div>
    </section>
  );
}
