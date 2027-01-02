import { socialProfiles } from "@/lib/social-profiles";
import { useAuth, homeFor } from "@/lib/auth";
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { PublicHeader, PublicFooter } from "@/components/MarketingShell";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  Bell,
  ClipboardCheck,
  FileText,
  HelpCircle,
  LayoutGrid,
  Layers,
  Lock,
  ShieldCheck,
  Smartphone,
  Thermometer,
  Truck,
  QrCode,
  PackageSearch,
  Sparkles,
  Settings2,
  Building2,
  Users,
  Wheat,
  CheckCircle2,
  Plus,
  Minus,
} from "lucide-react";

import { MARKETING_FAQS } from "@/lib/marketing-faqs";
import { COMMERCIAL_PLANS, formatPlanPrice, hasPlannedStandardRate } from "@/lib/commercial-plans";
import { PUBLIC_CONFIG, TRADING_STATEMENT } from "@/lib/public-config";
import { openCookieSettings } from "@/lib/cookie-consent";
import { ProductTourDialog } from "@/components/marketing/ProductTourDialog";
import { IndustryGallery } from "@/components/marketing/IndustryVisuals";
import { SolutionDirectory } from "@/components/marketing/SolutionDirectory";
import shotToday from "@/assets/screenshot-today.jpg";
import shotTemperature from "@/assets/screenshot-temperature.jpg";
import shotInspection from "@/assets/screenshot-inspection.jpg";
import shotDiary from "@/assets/screenshot-diary.jpg";
import shotHome from "@/assets/screenshot-home.jpg";
import mobileToday from "@/assets/mobile-today.jpg";
import mobileTemperature from "@/assets/mobile-temperature.jpg";
import mobileDiary from "@/assets/mobile-diary.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "UK Food Safety Management & HACCP Software | Haccora" },
      {
        name: "description",
        content:
          "Run your UK food safety management system with HACCP, daily checks, allergens, PPDS, equipment, traceability and inspection evidence in Haccora.",
      },
      {
        property: "og:title",
        content: "UK Food Safety Management & HACCP Software | Haccora",
      },
      {
        property: "og:description",
        content:
          "Run your UK food safety management system with HACCP, daily checks, allergens, PPDS, equipment, traceability and inspection evidence in Haccora.",
      },
      { property: "og:type", content: "website" },
      {
        name: "keywords",
        content:
          "UK food safety software, HACCP software, SFBB digital diary, allergen management, PPDS labelling, EHO inspection, food traceability, hospitality compliance",
      },
      { property: "og:url", content: "https://haccora.co.uk/" },
      {
        property: "og:image",
        content: "https://haccora.co.uk/og-haccora-v2.png",
      },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "UK Food Safety Management & HACCP Software | Haccora",
      },
      {
        name: "twitter:description",
        content:
          "Run your UK food safety management system with HACCP, daily checks, allergens, PPDS, equipment, traceability and inspection evidence in Haccora.",
      },
      {
        name: "twitter:image",
        content: "https://haccora.co.uk/og-haccora-v2.png",
      },
    ],
    links: [{ rel: "canonical", href: "https://haccora.co.uk/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              "@id": "https://haccora.co.uk/#organization",
              name: "Haccora",
              url: "https://haccora.co.uk/",
              logo: "https://haccora.co.uk/brand/haccora-logo.png",
              email: PUBLIC_CONFIG.legal.email,
              areaServed: { "@type": "Country", name: "United Kingdom" },
              ...(socialProfiles.length ? { sameAs: socialProfiles.map(({ href }) => href) } : {}),
            },
            {
              "@type": "WebSite",
              "@id": "https://haccora.co.uk/#website",
              name: "Haccora",
              url: "https://haccora.co.uk/",
              inLanguage: "en-GB",
              publisher: { "@id": "https://haccora.co.uk/#organization" },
            },
            {
              "@type": "SoftwareApplication",
              name: "Haccora",
              url: "https://haccora.co.uk/",
              applicationCategory: "BusinessApplication",
              applicationSubCategory: "Food safety management software",
              operatingSystem: "Web, iOS, Android",
              description:
                "Run your UK food safety management system with HACCP, daily checks, allergens, PPDS, equipment, traceability and inspection evidence in Haccora.",
              inLanguage: "en-GB",
              publisher: { "@id": "https://haccora.co.uk/#organization" },
              featureList: [
                "HACCP and safe methods",
                "Daily checks and temperature logs",
                "Allergen and PPDS evidence",
                "Supplier and batch traceability",
                "Staff training and equipment records",
                "Scoped inspection evidence",
                "Multi-site management",
              ],
            },
            {
              "@type": "FAQPage",
              mainEntity: MARKETING_FAQS.map(({ question, answer }) => ({
                "@type": "Question",
                name: question,
                acceptedAnswer: { "@type": "Answer", text: answer },
              })),
            },
          ],
        }),
      },
    ],
  }),
  component: PromoHome,
});

const MODULES = [
  {
    icon: ClipboardCheck,
    tone: "icon-3d",
    title: "Digital HACCP & safe methods",
    body: "SFBB-style safe methods, hazard analysis, critical limits and corrective actions kept current and signed off.",
  },
  {
    icon: Thermometer,
    tone: "icon-3d-green",
    title: "Temperature & monitoring",
    body: "Fridge, freezer, probe, cooking and cooling logs with out-of-range alerts and sensor integration.",
  },
  {
    icon: FileText,
    tone: "icon-3d-dark",
    title: "Daily diary & opening checks",
    body: "Opening, closing and cleaning routines completed on any device, timestamped with photo evidence.",
  },
  {
    icon: Wheat,
    tone: "icon-3d-green",
    title: "Allergens & PPDS labelling",
    body: "Recipe-level allergen evidence, PPDS label preparation and supplier change reviews before approval.",
  },
  {
    icon: Users,
    tone: "icon-3d-dark",
    title: "Staff compliance & training",
    body: "Inductions, training records, fitness to work and expiry reminders across every site.",
  },
  {
    icon: ShieldCheck,
    tone: "icon-3d",
    title: "Inspection evidence packs",
    body: "Prepare a scoped, dated evidence pack for inspection or internal review.",
  },
  {
    icon: Truck,
    tone: "icon-3d-dark",
    title: "Suppliers & purchasing",
    body: "Supplier records, purchasing, receiving checks and ingredient specification reviews.",
  },
  {
    icon: PackageSearch,
    tone: "icon-3d-green",
    title: "Stock, traceability & recalls",
    body: "Connect lots, recipes and sale evidence; record stock movements, waste and recall decisions.",
  },
  {
    icon: QrCode,
    tone: "icon-3d",
    title: "Equipment, QR & maintenance",
    body: "Equipment histories, printable QR labels, calibration and assigned maintenance checks.",
  },
  {
    icon: Settings2,
    tone: "icon-3d-green",
    title: "Routines & corrective actions",
    body: "Assign work, track exceptions, record resolutions and review the evidence trail.",
  },
  {
    icon: Sparkles,
    tone: "icon-3d-dark",
    title: "AI evidence assistant",
    body: "Review source-linked evidence and draft guidance when configured, with human approval.",
  },
  {
    icon: Building2,
    tone: "icon-3d",
    title: "Multi-site & business management",
    body: "Role-based dashboards, site oversight, team permissions, subscriptions and integrations.",
  },
];

const PLATFORM = [
  {
    icon: Smartphone,
    title: "Mobile app and PWA",
    body: "Responsive web and PWA, plus native core workflows that queue supported records when offline.",
  },
  {
    icon: Bell,
    title: "Alerts and notifications",
    body: "In-app alerts, with email and push delivery when the relevant providers are configured.",
  },
  {
    icon: Lock,
    title: "Roles, permissions and audit",
    body: "Owner, manager, chef, staff and read-only inspector roles with tenant isolation and full audit trails.",
  },
];

const SCREENS = [
  {
    id: "today",
    label: "Today's shift",
    src: shotToday,
    caption: "Open, monitor and close — the day's work in one focused screen.",
    alt: "Haccora Today's shift screen showing opening checks, monitoring and closing routines",
  },
  {
    id: "temperature",
    label: "Temperatures",
    src: shotTemperature,
    caption: "Fridge, freezer and probe readings with instant out-of-range flags.",
    alt: "Haccora temperature monitoring screen with walk-in fridge and freezer readings",
  },
  {
    id: "inspection",
    label: "Inspector mode",
    src: shotInspection,
    caption: "Generate a read-only evidence pack for the food control authority.",
    alt: "Haccora inspector mode screen generating a read-only evidence pack",
  },
  {
    id: "diary",
    label: "Daily diary",
    src: shotDiary,
    caption: "Timestamped opening, closing and cleaning records with sign-off.",
    alt: "Haccora daily diary screen listing completed opening and closing records",
  },
  {
    id: "site",
    label: "Website",
    src: shotHome,
    caption: "The public Haccora website, pricing, help centre and product tour.",
    alt: "Haccora marketing website homepage",
  },
] as const;

const MOBILE_SCREENS = [
  {
    id: "m-today",
    label: "Today's shift",
    src: mobileToday,
    caption: "Next required action, progress and one-tap start.",
    alt: "Haccora mobile app showing today's shift screen with next required action",
  },
  {
    id: "m-temperature",
    label: "Temperatures",
    src: mobileTemperature,
    caption: "Log fridge, freezer and probe readings in seconds.",
    alt: "Haccora mobile app temperature logging screen",
  },
  {
    id: "m-diary",
    label: "Daily diary",
    src: mobileDiary,
    caption: "Timestamped records with photo evidence and sign-off.",
    alt: "Haccora mobile app daily diary screen",
  },
] as const;

function ScreenshotGallery() {
  const [active, setActive] = useState(0);
  const screen = SCREENS[active]!;

  return (
    <div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden">
        {SCREENS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActive(index)}
            aria-pressed={index === active}
            className={`shrink-0 rounded-full px-3.5 py-2 text-[0.68rem] font-black uppercase tracking-widest transition-colors sm:px-4 sm:text-xs ${
              index === active
                ? "bg-[color:var(--color-alert-red)] text-white shadow-lg shadow-black/20"
                : "border border-white/15 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <figure className="mt-6">
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d0d] shadow-[0_50px_100px_-40px_rgba(0,0,0,0.95)] sm:rounded-[1.5rem]">
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4 sm:py-3">
            <span className="h-2 w-2 rounded-full bg-white/20 sm:h-2.5 sm:w-2.5" />
            <span className="h-2 w-2 rounded-full bg-white/20 sm:h-2.5 sm:w-2.5" />
            <span className="h-2 w-2 rounded-full bg-white/20 sm:h-2.5 sm:w-2.5" />
            <span className="ml-2 truncate rounded-md bg-white/5 px-2.5 py-1 text-[0.6rem] font-bold tracking-wide text-white/50 sm:ml-3 sm:px-3 sm:text-[0.65rem]">
              haccora.co.uk
            </span>
          </div>
          <img
            key={screen.id}
            src={screen.src}
            width={1440}
            height={759}
            loading="lazy"
            alt={screen.alt}
            className="aspect-[4/3] w-full animate-in object-cover object-top fade-in duration-300 sm:aspect-[1440/759]"
          />
        </div>
        <figcaption className="mt-4 min-h-[2.5rem] text-sm leading-relaxed text-white/60">
          {screen.caption}
        </figcaption>
      </figure>

      <div className="mt-12 md:mt-14">
        <p className="eyebrow text-[color:var(--color-alert-red-on-dark)]">On the floor</p>
        <h3 className="mt-2 text-xl font-black uppercase tracking-tight text-white sm:text-2xl">
          Built mobile-first for kitchen teams
        </h3>
        <p className="mt-2 max-w-2xl text-sm text-white/60">
          The same workspace as an installable app — thumb-friendly navigation, quick capture and
          offline-safe records on any phone.
        </p>

        <div
          aria-label="Haccora mobile app screenshots"
          role="region"
          tabIndex={0}
          className="-mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scroll-padding-inline:1rem] [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--color-alert-red-on-dark)] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-8 sm:overflow-visible sm:px-0 lg:grid-cols-3 [&::-webkit-scrollbar]:hidden"
        >
          {MOBILE_SCREENS.map((item) => (
            <figure
              key={item.id}
              className="flex w-[64vw] max-w-[230px] shrink-0 snap-start flex-col items-center sm:w-full sm:max-w-none"
            >
              <div className="relative mx-auto w-full max-w-[230px] rounded-[2.25rem] border border-white/15 bg-[#0d0d0d] p-2 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.95)]">
                <span className="absolute left-1/2 top-3.5 z-10 h-1.5 w-16 -translate-x-1/2 rounded-full bg-white/25" />
                <img
                  src={item.src}
                  width={780}
                  height={1688}
                  loading="lazy"
                  alt={item.alt}
                  className="aspect-[780/1688] w-full rounded-[1.75rem] object-cover object-top"
                />
              </div>
              <figcaption className="mt-4 flex flex-1 flex-col text-center">
                <span className="block text-xs font-black uppercase tracking-widest text-white sm:text-sm">
                  {item.label}
                </span>
                <span className="mt-1 block text-[0.8rem] leading-relaxed text-white/55 sm:text-sm">
                  {item.caption}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-3 text-center text-[0.65rem] font-bold uppercase tracking-widest text-white/50 sm:hidden">
          Swipe for more screens
        </p>
      </div>
    </div>
  );
}

const PROMO_ADVANTAGES = [
  {
    title: "Priced for independents",
    body: "From £9.99 per site a month, with an approval-only two-month trial available for suitable UK food businesses.",
  },
  {
    title: "Evidence that stands up",
    body: "Append-only history links the record to the user, premises, asset and device time, so corrective actions can't be quietly rewritten.",
  },
  {
    title: "Four-nation UK context",
    body: "England, Wales, Scotland and Northern Ireland profiles, SFBB-style safe methods, PPDS and allergen controls built in.",
  },
  {
    title: "Inspector Mode, scoped",
    body: "Time-limited, read-only access for an EHO or head office — not an anonymous public link to your whole account.",
  },
  {
    title: "Works offline, on any phone",
    body: "PWA plus native iOS and Android with an offline write queue, so a weak signal in the walk-in never loses a log.",
  },
  {
    title: "QR scan-to-work equipment",
    body: "Label a fridge or probe once and staff scan straight into the right check, with full service and calibration history.",
  },
] as const;

function PromoHome() {
  const { user, hydrated } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!hydrated || !user || new URLSearchParams(window.location.search).get("launch") !== "pwa")
      return;
    const destination = user.platformRole
      ? "/platform"
      : !user.organizationId
        ? "/onboarding"
        : user.serviceStatus !== "active"
          ? "/account-status"
          : homeFor(user.role);
    void navigate({ to: destination as never, replace: true });
  }, [hydrated, user, navigate]);
  return (
    <div className="marketing-shell min-h-screen bg-white text-foreground ">
      <PublicHeader />

      <main id="main-content" tabIndex={-1}>
        {/* Hero */}
        <section
          id="overview"
          className="relative isolate overflow-hidden bg-[#121315] text-white scroll-mt-32"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-80"
            style={{
              background:
                "radial-gradient(65% 85% at 7% 0%, rgba(200,16,46,0.24), transparent 75%)",
            }}
          />
          <div className="relative mx-auto grid max-w-[1400px] gap-x-12 px-4 py-8 md:px-8 md:py-14 lg:grid-cols-[0.95fr_1.05fr] lg:py-20">
            <div className="self-end">
              <p className="mb-4 text-xs font-bold uppercase tracking-widest text-white/80">
                Food safety management for UK businesses
              </p>
              <h1 className="text-[clamp(2.55rem,5vw,5rem)] font-black leading-[1.035] tracking-[-0.05em] text-balance">
                Safer kitchens. Simpler food safety.
              </h1>
            </div>
            <div className="my-5 min-w-0 self-center lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:my-0">
              <ProductTourDialog />
            </div>
            <div>
              <p className="lg:mt-4 max-w-xl text-sm leading-relaxed text-white/75 sm:mt-5 sm:text-base md:text-lg">
                Record daily checks, follow up on issues and find inspection evidence across every
                site.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  to="/contact"
                  search={{ interest: "trial" }}
                  className="btn-red w-full sm:w-auto"
                >
                  Request two-month trial <ArrowRight size={16} />
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/30 px-5 text-sm font-bold hover:bg-white/10"
                >
                  Compare plans
                </Link>
              </div>
              <a
                href="#screens"
                className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white underline underline-offset-4"
              >
                Explore the product screens <ArrowRight size={14} />
              </a>
            </div>
          </div>
          {/* Proof strip */}
          <div className="relative border-t border-white/10">
            <div className="mx-auto grid max-w-[1400px] grid-cols-2 gap-x-4 px-4 md:grid-cols-4 md:gap-px md:px-8">
              {[
                ["Connected", "food safety and operations"],
                ["Scoped", "inspection evidence packs"],
                ["Mobile", "daily evidence capture"],
                ["Multi-site", "oversight and audit trail"],
              ].map(([stat, label]) => (
                <div key={label} className="py-6 md:py-10">
                  <p className="text-xl font-black text-white sm:text-2xl md:text-3xl">{stat}</p>
                  <p className="mt-1 text-xs leading-snug text-white/55 md:text-sm">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Modules */}
        <section
          id="platform"
          className="mx-auto max-w-[1400px] scroll-mt-32 px-4 py-12 sm:py-16 md:px-8 md:py-24"
        >
          <p className="eyebrow">The platform</p>
          <h2 className="mt-3 font-black tracking-tight text-balance text-2xl sm:text-3xl md:text-4xl">
            Connected food safety, kitchen operations and business management
          </h2>
          <div className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {MODULES.map(({ icon: Icon, tone, title, body }) => (
              <article key={title} className="card-polished group p-6 md:p-7">
                <span className={`${tone} icon-3d-sm`}>
                  <Icon size={20} strokeWidth={2.2} />
                </span>
                <h3 className="mt-5 text-lg font-black leading-tight">{title}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{body}</p>
                <Link
                  to="/features"
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[color:var(--color-alert-red)] hover:underline"
                  aria-label={`Explore ${title}`}
                >
                  Explore features <ArrowRight size={13} />
                </Link>
              </article>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            Module availability depends on your plan, role and configured providers.
          </p>
        </section>

        {/* Screenshots */}
        <section id="screens" className="bg-black text-white scroll-mt-32">
          <div className="mx-auto max-w-[1400px] px-4 py-12 sm:py-16 md:px-8 md:py-24">
            <p className="eyebrow text-[color:var(--color-alert-red-on-dark)]">Inside Haccora</p>
            <h2 className="mt-3 font-black tracking-tight text-balance text-3xl sm:text-4xl lg:text-5xl">
              Explore the Haccora workspace
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-white/65 sm:text-base">
              Illustrative product screen; not live customer evidence. The current release and your
              granted role determine the tools available to you.
            </p>
            <div className="mt-8 sm:mt-10">
              <ScreenshotGallery />
            </div>
          </div>
        </section>

        {/* Platform strip */}
        <section id="operations" className="bg-black text-white scroll-mt-32">
          <div className="mx-auto grid max-w-[1400px] gap-4 px-4 py-12 sm:gap-5 sm:py-16 md:grid-cols-3 md:px-8 md:py-20">
            {PLATFORM.map(({ icon: Icon, title, body }) => (
              <article key={title} className="card-polished-dark p-6 md:p-7">
                <span className="icon-3d-dark icon-3d-sm">
                  <Icon size={20} strokeWidth={2.2} />
                </span>
                <h3 className="mt-5 text-lg font-black leading-tight">{title}</h3>
                <p className="mt-2 text-sm text-white/60 leading-relaxed">{body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Who it's for */}
        <section
          id="who-its-for"
          className="mx-auto max-w-[1400px] scroll-mt-32 px-4 py-12 sm:py-16 md:px-8 md:py-24"
        >
          <p className="eyebrow">Who it&apos;s for</p>
          <h2 className="mt-3 font-black tracking-tight text-balance text-3xl sm:text-4xl lg:text-5xl">
            Structured for food businesses in the United Kingdom
          </h2>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Restaurants and cafés, takeaways and fast food, pubs and bars, care homes and schools,
            bakeries, dark kitchens and multi-site groups.
          </p>

          <IndustryGallery />
          <div className="mt-6 flex flex-wrap gap-2">
            {["Bakeries", "Dark kitchens", "Multi-site groups"].map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-border bg-secondary px-3.5 py-1.5 text-xs font-bold text-secondary-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
          <div className="relative mt-10 flex flex-col gap-5 overflow-hidden rounded-2xl bg-black p-6 text-white shadow-[0_40px_80px_-40px_rgba(0,0,0,0.6)] sm:rounded-[1.75rem] sm:p-8 md:mt-12 md:flex-row md:items-center md:justify-between md:gap-6 md:p-12">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(60% 120% at 90% 20%, color-mix(in oklab, var(--color-alert-red) 40%, transparent) 0%, transparent 60%)",
              }}
            />
            <div className="relative">
              <h3 className="text-xl font-black sm:text-2xl md:text-3xl">Explore Haccora</h3>
              <p className="mt-2 max-w-xl text-sm text-white/70 sm:text-base">
                See how opening checks, delivery records and corrective actions fit into one shift.
              </p>
            </div>
            <Link to="/home" className="btn-red relative w-full shrink-0 md:w-auto">
              View product tour <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        {/* Pricing */}
        <section
          id="pricing"
          className="border-t border-border bg-white scroll-mt-32"
          aria-labelledby="promo-pricing-heading"
        >
          <div className="mx-auto max-w-[1400px] px-4 py-12 sm:py-16 md:px-8 md:py-24">
            <p className="eyebrow">Pricing</p>
            <h2
              id="promo-pricing-heading"
              className="mt-3 font-black tracking-tight text-balance text-3xl sm:text-4xl lg:text-5xl"
            >
              A plan for every business
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
              Tenant owners are approved by Haccora for either a two-month trial or a paid plan.
              Prices exclude VAT and are billed in GBP. Founding offers are confirmed at approval;
              planned standard rates are not active checkout prices.
            </p>

            <div className="-mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-5 [&::-webkit-scrollbar]:hidden">
              {COMMERCIAL_PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`relative flex w-[78vw] max-w-[320px] shrink-0 snap-start flex-col p-7 sm:w-full sm:max-w-none ${
                    plan.featured
                      ? "card-polished-dark text-white ring-4 ring-[color:var(--color-alert-red)]/60"
                      : "card-polished text-black"
                  }`}
                >
                  <div className="mb-3 flex min-h-[1.75rem] items-start">
                    {plan.featured && (
                      <span className="inline-flex items-center rounded-full bg-[color:var(--color-alert-red)] px-3 py-1 text-[10px] font-black uppercase leading-tight tracking-[0.14em] text-white shadow-lg">
                        Most popular
                      </span>
                    )}
                  </div>
                  <h3 className="display-black text-2xl">{plan.name}</h3>
                  <p
                    className={`mt-2 min-h-[2.5rem] text-sm leading-snug ${plan.featured ? "text-white/70" : "text-black/60"}`}
                  >
                    {plan.blurb}
                  </p>
                  <div className="mt-5 flex flex-wrap items-baseline gap-x-2">
                    <span className="display-black text-4xl">
                      {formatPlanPrice(plan.pricePence)}
                    </span>
                    <span
                      className={`text-xs ${plan.featured ? "text-white/70" : "text-black/60"}`}
                    >
                      {plan.pricePence === null ? "by quotation" : "/month + VAT"}
                    </span>
                  </div>
                  {hasPlannedStandardRate(plan) && (
                    <p className="mt-2 text-xs opacity-80">
                      Founding offer · planned standard {formatPlanPrice(plan.standardPence)}/month
                    </p>
                  )}
                  {plan.code === "franchise" && (
                    <p className="mt-2 text-xs">Indicative · quote only</p>
                  )}
                  <p className="mt-3 text-sm font-bold">
                    {plan.sites} · {plan.seats}
                  </p>
                  <ul className="mt-5 space-y-2 text-sm">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className={plan.featured ? "text-white/80" : "text-black/65"}
                      >
                        ✓ {feature}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-6">
                    <Link
                      to={plan.code === "franchise" ? "/pricing" : "/contact"}
                      search={
                        plan.code === "franchise"
                          ? {}
                          : plan.code === "enterprise"
                            ? { plan: plan.code }
                            : { interest: "trial", plan: plan.code }
                      }
                      className={`inline-flex w-full items-center justify-center rounded-full py-3 text-sm font-black uppercase tracking-wider transition ${
                        plan.featured
                          ? "bg-[color:var(--color-alert-green)] text-white hover:brightness-110"
                          : "bg-black text-white hover:bg-[color:var(--color-alert-red)]"
                      }`}
                    >
                      {plan.code === "franchise"
                        ? "Network quotation"
                        : plan.code === "enterprise"
                          ? "Talk to us"
                          : "Request trial"}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-center text-[0.65rem] font-bold uppercase tracking-widest text-black/60 sm:hidden">
              Swipe for more plans
            </p>

            <div className="mt-14">
              <p className="eyebrow">How we compare</p>
              <h3 className="mt-3 display-black text-2xl uppercase tracking-tight sm:text-3xl">
                Where Haccora wins
              </h3>
              <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
                UK food-safety apps mostly cover the same daily logs. These are the differences we
                compete on — not hygiene-rating promises, which no software can make.
              </p>
              <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {PROMO_ADVANTAGES.map((item) => (
                  <div key={item.title} className="card-polished flex flex-col p-6">
                    <h3 className="text-base font-black text-black">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-black/65">{item.body}</p>
                  </div>
                ))}
              </div>
              <p className="mt-6 max-w-3xl text-xs leading-relaxed text-muted-foreground">
                Haccora helps you build and evidence a HACCP-based food-safety management system.
                Although it cannot guarantee a Food Hygiene Rating, it goes a long way towards it
                and towards compliance with statutory food-safety requirements.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section
          id="faqs"
          className="border-t border-border bg-secondary/40 scroll-mt-32"
          aria-labelledby="promo-faq-heading"
        >
          <div className="mx-auto max-w-[900px] px-4 py-12 sm:py-16 md:px-8 md:py-24">
            <p className="eyebrow">FAQs</p>
            <h2
              id="promo-faq-heading"
              className="mt-3 font-black tracking-tight text-balance text-3xl sm:text-4xl lg:text-5xl"
            >
              Questions, answered
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
              Clear answers about UK compliance, inspections, devices, security and subscriptions.
            </p>
            <Link to="/help" className="btn-red mt-9">
              Search the Haccora Help Centre <ArrowRight size={15} />
            </Link>
            <a
              className="inline-flex min-h-12 items-center px-4 font-bold underline underline-offset-4"
              href="/status"
            >
              Check service status
            </a>

            <div className="mt-8 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-[0_30px_60px_-45px_rgba(0,0,0,0.5)] sm:mt-10">
              {MARKETING_FAQS.map(({ question, answer }) => (
                <details key={question} className="group px-4 py-4 sm:px-6 sm:py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--color-alert-red)]">
                    <span className="text-[0.95rem] font-black leading-snug sm:text-base">
                      {question}
                    </span>
                    <span
                      aria-hidden
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-colors group-open:bg-[color:var(--color-alert-red)] group-open:text-white"
                    >
                      <Plus size={15} className="group-open:hidden" />
                      <Minus size={15} className="hidden group-open:block" />
                    </span>
                  </summary>
                  <p className="mt-3 pr-10 text-sm leading-relaxed text-muted-foreground">
                    {answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <SolutionDirectory />
      </main>

      <div className="bg-[#121315] text-white/80">
        <div className="mx-auto max-w-[1400px] px-4 md:px-8 py-10 flex flex-col gap-5 text-xs">
          <nav
            aria-label="Legal"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 font-black uppercase tracking-widest"
          >
            <Link to="/legal/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link to="/legal/cookies" className="hover:text-white">
              Cookies
            </Link>
            <Link to="/legal/terms" className="hover:text-white">
              Terms
            </Link>
            <Link to="/legal/data-processing" className="hover:text-white">
              Data processing
            </Link>
            <Link to="/legal/accessibility" className="hover:text-white">
              Accessibility
            </Link>
            <Link to="/legal/complaints" className="hover:text-white">
              Complaints
            </Link>
            <Link to="/legal/company-details" className="hover:text-white">
              Company details
            </Link>
            <button
              type="button"
              onClick={openCookieSettings}
              className="uppercase tracking-widest hover:text-white"
            >
              Cookie settings
            </button>
          </nav>
        </div>
      </div>

      <PublicFooter />
    </div>
  );
}
