import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  BookOpenCheck,
  ChevronRight,
  ClipboardCheck,
  ScanLine,
  Sparkles,
  Thermometer,
  Truck,
  Trash2,
  CalendarDays,
  PackageX,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { canAccess, useAuth, type NavKey } from "@/lib/auth";
import { can, type Action } from "@/lib/permissions";
import { matchesWorkspaceSearch } from "@/lib/workspace-navigation";
import { useState } from "react";

export const Route = createFileRoute("/app/quick-log")({
  component: QuickLog,
});

type QuickAction = {
  title: string;
  body: string;
  to: string;
  nav: NavKey;
  icon: LucideIcon;
  action?: Action;
};

const QUICK_ACTIONS: QuickAction[] = [
  {
    title: "Temperature",
    body: "Fridge, freezer, cooking or cooling reading",
    to: "/app/temperature",
    nav: "temperature",
    icon: Thermometer,
  },
  {
    title: "Daily check",
    body: "Opening, closing and routine evidence",
    to: "/app/checks",
    nav: "checks",
    icon: ClipboardCheck,
  },
  {
    title: "Delivery",
    body: "Accept or reject incoming goods",
    to: "/app/goodsin",
    nav: "goodsin",
    icon: Truck,
    action: "purchasing.receive",
  },
  {
    title: "Cleaning",
    body: "Complete the current site schedule",
    to: "/app/cleaning",
    nav: "cleaning",
    icon: Sparkles,
  },
  {
    title: "Waste",
    body: "Record quantity, reason and known cost",
    to: "/app/waste",
    nav: "waste",
    icon: Trash2,
  },
  {
    title: "Daily diary",
    body: "Record problems and corrective action",
    to: "/app/diary",
    nav: "checks",
    icon: BookOpenCheck,
  },
  {
    title: "Incident",
    body: "Report a food-safety event",
    to: "/app/incidents",
    nav: "incidents",
    icon: AlertTriangle,
    action: "incidents.report",
  },
  {
    title: "Current allergens & PPDS",
    body: "Review recipe information and controlled label versions",
    to: "/app/ppds",
    nav: "recipes",
    icon: Wheat,
  },
  {
    title: "Product recall",
    body: "Review quarantined batches and recall actions",
    to: "/app/recalls",
    nav: "recalls",
    icon: PackageX,
  },
  {
    title: "My shift",
    body: "Review rota and record clock-in or clock-out",
    to: "/app/rota",
    nav: "rota",
    icon: CalendarDays,
  },
  {
    title: "Scan equipment",
    body: "Open the asset and append trusted evidence",
    to: "/app/assets/scan",
    nav: "assets",
    icon: ScanLine,
    action: "assets.record",
  },
];

function QuickLog() {
  const { user } = useAuth();
  const [group, setGroup] = useState("All");
  const [query, setQuery] = useState("");
  if (!user) return null;
  if (
    user.role === "inspector" ||
    user.serviceStatus !== "active" ||
    !user.organizationId ||
    !user.locationId
  ) {
    return (
      <p className="p-5 text-sm">
        An active authorised premises is required to record new evidence.
      </p>
    );
  }
  const visible = QUICK_ACTIONS.filter(
    (item) =>
      canAccess(user.role, item.nav, user.inspectorScopes) &&
      (!item.action || can(user.role, item.action, user.actionPermissions)),
  );

  const groupFor = (to: string) =>
    ["/app/goodsin", "/app/waste", "/app/ppds"].includes(to)
      ? "Food & stock"
      : ["/app/incidents", "/app/recalls"].includes(to)
        ? "Issues"
        : "Shift tasks";
  const groups = ["All", ...new Set(visible.map((item) => groupFor(item.to)))];
  const current = groups.includes(group) ? group : "All";
  const matching = visible.filter(
    (item) =>
      (current === "All" || groupFor(item.to) === current) &&
      matchesWorkspaceSearch(query, item.title, item.body, item.to),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 pb-24 md:p-8">
      <header>
        <div className="eyebrow">Quick log</div>
        <h1 className="mt-1">What are you recording?</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Choose one task. Haccora opens the shortest authorised workflow and keeps the result
          tenant-scoped, attributable and ready for review.
        </p>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Task type">
        {groups.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={current === name}
            className="min-h-12 rounded-full border px-4 text-sm font-semibold aria-pressed:bg-foreground aria-pressed:text-background"
            onClick={() => setGroup(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        <label htmlFor="quick-log-search" className="text-sm font-semibold">
          Find an authorised task
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="quick-log-search"
            type="search"
            value={query}
            onChange={(event) => {
              setGroup("All");
              setQuery(event.target.value);
            }}
            placeholder="e.g. freezer, QR code or delivery"
            className="min-h-12 min-w-0 flex-1 rounded-lg border border-input bg-background px-3"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setGroup("All");
                setQuery("");
              }}
              className="min-h-12 rounded-lg border border-border px-3 text-sm font-medium"
            >
              Clear
            </button>
          )}
        </div>
        <p role="status" className="text-xs text-muted-foreground">
          {matching.length} of {visible.length} available tasks
        </p>
      </div>
      {matching.length === 0 && (
        <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
          {visible.length === 0
            ? "No quick-log tasks are available for your current access."
            : "No matching tasks. Try a different term or clear the search."}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {matching.map(({ title, body, to, icon: Icon }) => (
          <Link
            key={to}
            to={to as never}
            className="group flex min-h-20 items-center gap-3 rounded-xl border border-border bg-card p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color:var(--color-alert-red)]/10 text-[color:var(--color-alert-red)]">
              <Icon size={19} strokeWidth={2.4} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold">{title}</span>
              <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">{body}</span>
            </span>
            <ChevronRight
              size={17}
              className="text-muted-foreground transition group-hover:translate-x-0.5"
            />
          </Link>
        ))}
      </div>
    </div>
  );
}
