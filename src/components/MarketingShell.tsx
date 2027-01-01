import { useAuth, homeFor } from "@/lib/auth";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, X, ArrowRight } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { PUBLIC_CONFIG, TRADING_STATEMENT } from "@/lib/public-config";
import { FollowBar } from "@/components/SocialIcons";

const links = [
  ["/home", "Product tour"],
  ["/features", "Features"],
  ["/pricing", "Pricing"],
  ["/blog", "Resources"],
  ["/help", "Help"],
  ["/contact", "Contact"],
] as const;
export function PublicHeader() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();
  const destination = user
    ? user.platformRole
      ? "/platform"
      : user.organizationId
        ? homeFor(user.role)
        : "/onboarding"
    : "/login";
  const [open, toggle] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setInteractive(true);
    toggle(false);
  }, [path]);
  const menu = links.map(([url, label]) => (
    <Link
      key={url}
      to={url}
      onClick={() => toggle(false)}
      className="flex min-h-12 items-center rounded-xl px-3 text-sm font-semibold text-white/85 hover:bg-white/10 hover:text-white"
      activeProps={{
        className: "bg-white/10 text-white underline decoration-red-400 underline-offset-8",
      }}
    >
      {label}
    </Link>
  ));
  return (
    <header
      className="sticky top-0 z-40 border-b border-white/10 bg-[#121315] text-white"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          toggle(false);
          trigger.current?.focus();
        }
      }}
    >
      <nav aria-label="Installed app" className="public-tabs">
        {(
          [
            ["/", "Home"],
            ["/features", "Features"],
            ["/pricing", "Pricing"],
            ["/help", "Help"],
            [destination, user ? "Dashboard" : "Sign in"],
          ] as const
        ).map(([url, label]) => (
          <Link
            key={url}
            to={url as never}
            activeOptions={{ exact: true }}
            activeProps={{ "aria-current": "page" }}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-2 px-4 py-2 md:px-8">
        <BrandLogo light imgClassName="h-11 w-auto max-w-[34vw] lg:h-14" />
        <nav aria-label="Primary" className="hidden xl:flex">
          {menu}
        </nav>
        <div className="flex items-center gap-1 sm:gap-3">
          <Link
            to={destination as never}
            className="inline-flex min-h-11 items-center px-2 text-sm font-bold hover:underline"
          >
            {user ? "Dashboard" : "Sign in"}
          </Link>
          <Link
            className="hidden min-h-11 items-center gap-2 rounded-xl bg-[#c8102e] px-4 text-sm font-bold text-white hover:bg-[#ab0c28] sm:inline-flex"
            to="/contact"
            search={{ interest: "trial" }}
          >
            Request trial <ArrowRight size={15} />
          </Link>
          <button
            type="button"
            disabled={!interactive}
            ref={trigger}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => toggle(!open)}
            className="grid size-11 place-items-center rounded-xl bg-white/10 xl:hidden"
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      <nav
        id="site-menu"
        aria-label="Mobile navigation"
        hidden={!open}
        className="max-h-[75dvh] overflow-auto border-t border-white/10 p-4 xl:hidden"
      >
        {menu}
        <Link
          className="flex min-h-12 items-center justify-center rounded-xl bg-[#c8102e] text-sm font-bold text-white"
          to="/contact"
          search={{ interest: "trial" }}
          onClick={() => toggle(false)}
        >
          Request two-month trial
        </Link>
      </nav>
    </header>
  );
}
export function PublicFooter() {
  return (
    <footer className="bg-[#121315] text-white/80">
      <div className="mx-auto max-w-[1400px] px-5 py-10 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <BrandLogo light imgClassName="h-12 w-auto" />
          <FollowBar dark />
        </div>
        <nav
          aria-label="Footer"
          className="mt-6 flex flex-wrap gap-x-6 border-y border-white/15 py-3 text-sm font-semibold"
        >
          {[
            ...links,
            ["/areas", "UK area guides"],
            ["/status", "Service status"],
            ["/free-tools/haccp-plan-template", "Free HACCP template"],
            ["/legal/company-details", "Company details"],
            ["/legal/privacy", "Privacy"],
            ["/legal/terms", "Terms"],
          ].map(([to, title]) => (
            <a href={to} key={to} className="inline-flex min-h-11 items-center hover:underline">
              {title}
            </a>
          ))}
        </nav>
        <p className="mt-6 text-sm">
          © {new Date().getFullYear()} {PUBLIC_CONFIG.legal.companyName}. {TRADING_STATEMENT}
        </p>
      </div>
    </footer>
  );
}
export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div className="marketing-shell flex min-h-screen flex-col bg-white text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
