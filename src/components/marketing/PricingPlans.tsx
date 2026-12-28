import { COMMERCIAL_PLANS, formatPlanPrice, hasPlannedStandardRate } from "@/lib/commercial-plans";
import { useI18n } from "@/lib/i18n";

export function Pricing() {
  const { t } = useI18n();
  return (
    <section id="pricing" className="bg-white">
      <div className="mx-auto max-w-[1400px] px-4 md:px-8 py-16 md:py-32">
        <div className="max-w-3xl">
          <div className="eyebrow">{t("pricing.eyebrow") ?? "Plans"}</div>
          <h2 className="mt-4 display-black text-3xl md:text-6xl">{t("pricing.title")}</h2>
          <p className="mt-5 text-black/60">{t("pricing.subtitle")}</p>
        </div>
        <div className="mt-12 grid md:grid-cols-2 xl:grid-cols-5 gap-5 items-stretch">
          {COMMERCIAL_PLANS.map((p) => (
            <div
              key={p.code}
              className={`relative flex h-full flex-col p-8 ${
                p.featured
                  ? "card-polished-dark text-white ring-4 ring-[color:var(--color-alert-red)]/60"
                  : "card-polished text-black"
              }`}
            >
              <div className="mb-4 flex min-h-[1.75rem] items-start">
                {p.featured && (
                  <span className="inline-flex items-center rounded-full px-3 py-1 text-[10px] font-black leading-tight tracking-[0.14em] uppercase text-white bg-[color:var(--color-alert-red)] shadow-lg">
                    {t("pricing.featured") ?? "Most Popular"}
                  </span>
                )}
              </div>

              <h3 className="display-black text-2xl">{p.name}</h3>
              <p
                className={`text-sm mt-2 min-h-[2.5rem] leading-snug ${p.featured ? "text-white/70" : "text-black/60"}`}
              >
                {p.blurb}
              </p>
              <div className="mt-6 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="display-black text-5xl">{formatPlanPrice(p.pricePence)}</span>
                {p.code !== "enterprise" && (
                  <span className={`text-sm ${p.featured ? "text-white/70" : "text-black/60"}`}>
                    {t("pricing.perMonth")}
                  </span>
                )}
              </div>
              {hasPlannedStandardRate(p) && (
                <p className="mt-2 text-xs opacity-80">
                  Current founding offer · planned standard {formatPlanPrice(p.standardPence)}/month
                </p>
              )}
              {p.code === "franchise" && <p className="mt-2 text-xs">Indicative · quote only</p>}
              <p className="mt-3 text-sm font-bold">
                {p.sites} · {p.seats}
              </p>
              <ul className="mt-5 space-y-2 text-sm">
                {p.features.map((feature) => (
                  <li key={feature} className={p.featured ? "text-white/80" : "text-black/65"}>
                    ✓ {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-7">
                <a
                  href={
                    p.code === "franchise"
                      ? "#franchise-heading"
                      : p.code === "enterprise"
                        ? "/contact?plan=enterprise"
                        : "/contact?interest=trial&plan=" + p.code
                  }
                  className={`inline-flex w-full items-center justify-center rounded-full py-3 text-sm font-black tracking-wider uppercase transition ${
                    p.featured
                      ? "bg-[color:var(--color-alert-green)] text-white hover:brightness-110"
                      : "bg-black text-white hover:bg-[color:var(--color-alert-red)]"
                  }`}
                >
                  {p.code === "franchise"
                    ? "Estimate network"
                    : p.code === "enterprise"
                      ? "Contact sales"
                      : "Request two-month trial"}
                </a>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-6 text-sm text-black/60">
          Trials and tenant owner accounts are approval-only. Approved trials run for two months;
          VAT is added to paid plans where applicable. Founding offers are confirmed at approval;
          planned standard rates are not active checkout prices. Existing contracts are unchanged.
        </p>
      </div>
    </section>
  );
}
