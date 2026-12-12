import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import shotToday from "@/assets/screenshot-today.jpg";
import shotTemperature from "@/assets/screenshot-temperature.jpg";
import shotInspection from "@/assets/screenshot-inspection.jpg";

const sectors = [
  {
    slug: "restaurants-and-cafes",
    to: "/industries/restaurants-and-cafes",
    title: "Restaurants & cafés",
    image: "/images/sectors/restaurant.svg",
    alt: "Illustration of a restaurant kitchen with a prep bench, cooking station and checks.",
    detail: "Opening checks, fridge logs, allergen evidence and inspection preparation.",
  },
  {
    slug: "takeaways-and-fast-food",
    to: "/industries/takeaways-and-fast-food",
    title: "Takeaways & fast food",
    image: "/images/sectors/takeaway.svg",
    alt: "Illustration of takeaway cooking equipment, food packaging and order preparation.",
    detail: "Fryer checks, deliveries, oil quality and menu evidence during busy service.",
  },
  {
    slug: "pubs-and-bars",
    to: "/industries/pubs-and-bars",
    title: "Pubs & bars",
    image: "/images/sectors/pub.svg",
    alt: "Illustration of a pub service counter with taps, glasses and a chilled cabinet.",
    detail: "Kitchen and cellar routines, line cleaning and duty-manager handovers.",
  },
  {
    slug: "care-homes-and-schools",
    to: "/industries/care-homes-and-schools",
    title: "Care homes & schools",
    image: "/images/sectors/catering.svg",
    alt: "Illustration of an institutional catering counter, meal trays and dietary records.",
    detail: "Meal service, dietary requirements, staff evidence and accountable reviews.",
  },
] as const;

export function IndustryVisual({ slug }: { slug: string }) {
  const sector = sectors.find((item) => item.slug === slug);
  if (!sector) return null;
  return (
    <figure className="min-w-0 overflow-hidden rounded-3xl border border-black/10 bg-[#f4f2ef]">
      <img
        src={sector.image}
        alt={sector.alt}
        width={800}
        height={520}
        decoding="async"
        className="block h-auto w-full"
      />
      <figcaption className="border-t border-black/10 bg-white px-5 py-4 text-sm text-black/70">
        <span className="block font-black text-black">{sector.title}</span>
        {sector.detail}
        <span className="mt-1 block text-xs">
          Illustrative workflow, not live customer evidence.
        </span>
      </figcaption>
    </figure>
  );
}

export function IndustryGallery() {
  return (
    <nav
      aria-label="Industry sector guides"
      className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {sectors.map((sector) => (
        <Link
          key={sector.slug}
          to={sector.to}
          className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm transition-colors hover:border-[color:var(--color-alert-red)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--color-alert-red)]"
        >
          <img
            src={sector.image}
            alt=""
            width={800}
            height={520}
            loading="lazy"
            decoding="async"
            className="aspect-[20/13] w-full object-cover"
          />
          <div className="flex flex-1 flex-col p-5">
            <h3 className="text-lg font-black">{sector.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{sector.detail}</p>
            <span className="mt-auto inline-flex items-center gap-2 pt-4 text-sm font-bold">
              Explore sector <ArrowRight size={16} aria-hidden="true" />
            </span>
          </div>
        </Link>
      ))}
    </nav>
  );
}

const workflow = [
  {
    title: "Open the shift",
    image: shotToday,
    alt: "Haccora product preview of the daily shift workspace.",
    detail: "Review the day's assigned checks and choose the next action.",
  },
  {
    title: "Record and follow up",
    image: shotTemperature,
    alt: "Haccora product preview of the temperature logging workspace.",
    detail: "Enter a reading, review a deviation and retain attributable follow-up evidence.",
  },
  {
    title: "Review the evidence",
    image: shotInspection,
    alt: "Haccora product preview of the inspection workspace.",
    detail: "Review the permitted site records and prepare the inspection evidence.",
  },
] as const;

export function WorkflowShowcase() {
  return (
    <section className="border-b border-border bg-secondary/40" aria-labelledby="workflow-showcase">
      <div className="mx-auto max-w-[1400px] px-4 py-12 md:px-8 md:py-16">
        <p className="eyebrow">From opening to inspection</p>
        <h2 id="workflow-showcase" className="mt-3 display-black text-2xl md:text-4xl">
          A working day, made clearer
        </h2>
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Product previews explain the intended journey. The private training workspace uses
          fictional records to practise representative exercises.
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {workflow.map((step, index) => (
            <figure key={step.title} className="overflow-hidden rounded-2xl border bg-card">
              <div className="aspect-[16/10] bg-[#e9eaeb] p-3">
                <img
                  src={step.image}
                  alt={step.alt}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full rounded-lg object-contain"
                />
              </div>
              <figcaption className="p-5">
                <span className="text-xs font-black text-muted-foreground">Step {index + 1}</span>
                <h3 className="mt-2 text-lg font-black">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.detail}</p>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="https://haccora.co.uk/practice" className="btn-red">
            Open guided practice
          </a>
          <Link to="/contact" search={{ access: "demo" }} className="btn-red-outline">
            Request private demo access
          </Link>
        </div>
      </div>
    </section>
  );
}
