import { PublicHeader, PublicFooter } from "@/components/MarketingShell";
import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export const Route = createFileRoute("/legal")({
  component: LegalLayout,
});

function LegalLayout() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const items: Array<{ to: string; k: string }> = [
    { to: "/legal/company-details", k: "footer.company" },
    { to: "/legal/privacy", k: "footer.privacy" },
    { to: "/legal/terms", k: "footer.terms" },
    { to: "/legal/cookies", k: "footer.cookies" },
    { to: "/legal/data-processing", k: "footer.dataProcessing" },
    { to: "/legal/accessibility", k: "footer.accessibility" },
    { to: "/legal/complaints", k: "footer.complaints" },
  ];
  return (
    <div className="min-h-screen bg-white text-foreground">
      <PublicHeader />

      <div className="mx-auto grid max-w-[1180px] gap-8 px-4 py-10 md:px-8 md:py-14 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 h-max">
          <div className="text-xs font-black uppercase tracking-widest text-black/60">
            {t("legal.title")}
          </div>
          <nav className="mt-4 flex lg:flex-col gap-1 flex-wrap">
            {items.map((i) => {
              const active = pathname === i.to;
              return (
                <Link
                  key={i.to}
                  to={i.to}
                  className={`px-3 py-2 rounded-lg text-sm font-bold transition ${
                    active
                      ? "bg-black text-white"
                      : "text-black/70 hover:bg-black/5 hover:text-black"
                  }`}
                >
                  {t(i.k)}
                </Link>
              );
            })}
          </nav>
        </aside>
        <main className="max-w-[760px]">
          <Outlet />
        </main>
      </div>
      <PublicFooter />
    </div>
  );
}
