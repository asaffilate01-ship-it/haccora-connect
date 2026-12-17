import { WasteStockPosting } from "@/components/WasteStockPosting";
import { GovernedReviewCard } from "@/components/GovernedReviewCard";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canAccess, useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import {
  WASTE_REASONS,
  confirmsWasteWrite,
  parseWasteForm,
  recordedGbp,
  summarizeWaste,
  verifyWastePeriod,
  type WasteForm,
  type WasteRow,
  type WasteScope,
} from "@/lib/waste-evidence";
import { Loader2, PlusCircle, Search } from "lucide-react";

export const Route = createFileRoute("/app/waste")({ component: WastePage });

const fields =
  "id,organization_id,location_id,user_id,item,qty,unit,reason,note,cost_gbp,cost_eur,source_currency,logged_at";
const PAGE_SIZE = 25;
const emptyForm: WasteForm = { item: "", qty: "", unit: "kg", reason: "", note: "", cost: "" };
const money = (value: number) =>
  value.toLocaleString("en-GB", { style: "currency", currency: "GBP" });
const quantity = (value: number) => value.toLocaleString("en-GB", { maximumFractionDigits: 6 });

type Write = NonNullable<ReturnType<typeof parseWasteForm>> & {
  id: string;
  organization_id: string;
  location_id: string;
  user_id: string;
};

type Workspace = WasteScope & {
  userId: string;
  canReviewStock: boolean;
  canPostStock: boolean;
  canReviewExpiry: boolean;
};

function WastePage() {
  const { user } = useAuth();
  if (
    !user?.organizationId ||
    !user.locationId ||
    user.serviceStatus !== "active" ||
    !canAccess(user.role, "waste", user.inspectorScopes)
  ) {
    return <p className="p-5 text-sm">Select an authorised active kitchen to review waste.</p>;
  }
  return (
    <SiteWaste
      key={JSON.stringify([user.id, user.organizationId, user.locationId, user.role])}
      organizationId={user.organizationId}
      locationId={user.locationId}
      userId={user.id}
      canPostStock={["owner", "manager", "chef"].includes(user.role)}
      canReviewStock={canAccess(user.role, "stock", user.inspectorScopes)}
      canReviewExpiry={canAccess(user.role, "expiry", user.inspectorScopes)}
    />
  );
}

function SiteWaste({
  organizationId,
  locationId,
  userId,
  canReviewStock,
  canPostStock,
  canReviewExpiry,
}: Workspace) {
  const [reviewId, setReviewId] = useState("");
  const [period, setPeriod] = useState(7);
  const [today, setToday] = useState(() => operationalDate(new Date(), "Europe/London"));
  const [rows, setRows] = useState<WasteRow[]>([]);
  const [loadedKey, setLoadedKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [pending, setPending] = useState<Write | null>(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  const lock = useRef(false);

  const key = `${today}:${period}`;
  const ready = !loading && !loadError && loadedKey === key;
  const scope = { organizationId, locationId };
  const from = operationalDate(new Date(today + "T12:00:00Z"), "Europe/London", 1 - period);
  const load = useCallback(async () => {
    const request = ++generation.current;
    const current = () => mounted.current && request === generation.current;
    setLoading(true);
    setLoadError("");
    setLoadedKey("");
    setRows([]);
    try {
      const window = {
        start: operationalDay(new Date(from + "T12:00:00Z"), "Europe/London").start,
        end: operationalDay(new Date(today + "T12:00:00Z"), "Europe/London").end,
      };
      const data = await readEvidencePages(
        (first, last) =>
          supabase
            .from("waste_entries")
            .select(fields, { count: "exact" })
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .gte("logged_at", window.start)
            .lt("logged_at", window.end)
            .order("logged_at", { ascending: false })
            .order("id", { ascending: false })
            .range(first, last),
        (row) => row.id,
        current,
      );
      const verified = verifyWastePeriod(data, { organizationId, locationId }, window);
      summarizeWaste(verified);
      if (!current()) return;
      setRows(verified);
      setLoadedKey(key);
      setPage(0);
    } catch {
      if (current()) {
        setLoadError(
          "Waste evidence is unavailable or exceeds the review limit. Try a shorter period and refresh.",
        );
      }
    } finally {
      if (current()) setLoading(false);
    }
  }, [organizationId, locationId, from, today, key]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
    };
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => {
      if (lock.current) return;
      const day = operationalDate(new Date(), "Europe/London");
      if (day !== today) setToday(day);
      else void load();
    };
    const timer = window.setInterval(() => {
      if (!lock.current) setToday(operationalDate(new Date(), "Europe/London"));
    }, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      generation.current += 1;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [load, today]);

  const summary = useMemo(() => summarizeWaste(rows), [rows]);
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (!reason || row.reason === reason) &&
        [row.item, row.reason, row.unit, row.note].some((value) =>
          (value ?? "").toLowerCase().includes(query),
        ),
    );
  }, [rows, reason, search]);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const visible = matches.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const parsed = parseWasteForm(form);

  const save = async () => {
    if (!ready || lock.current || (!pending && !parsed)) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const values: Write = pending ?? {
        ...parsed!,
        id: crypto.randomUUID(),
        organization_id: organizationId,
        location_id: locationId,
        user_id: userId,
      };
      setPending(values);
      const result = await supabase
        .from("waste_entries")
        .insert(values)
        .select(fields)
        .maybeSingle();
      let saved = result.data;
      if (result.error || !saved) {
        const prior = await supabase
          .from("waste_entries")
          .select(fields)
          .eq("id", values.id)
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("user_id", userId)
          .maybeSingle();
        if (prior.error) throw prior.error;
        saved = prior.data;
      }
      if (!confirmsWasteWrite(saved, values, scope)) throw new Error("Waste save unconfirmed");
      if (mounted.current) {
        setPending(null);
        setForm(emptyForm);
        setOpen(false);
        setNotice("Waste evidence saved. Stock balances have not changed.");
      }
    } catch {
      if (mounted.current) {
        setNotice(
          "Save not confirmed. Retry the same entry or review the register before leaving.",
        );
      }
    } finally {
      lock.current = false;
      if (mounted.current) {
        setBusy(false);
        const day = operationalDate(new Date(), "Europe/London");
        if (day !== today) setToday(day);
        else await load();
      }
    }
  };

  return (
    <main className="space-y-6 p-4 sm:p-6 xl:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">Sustainability · selected kitchen</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Waste & food-cost review</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Record losses, review reasons and investigate preventable waste.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={busy || loading}
            onClick={() => void load()}
          >
            Refresh
          </button>
          <button
            className="btn-alert-solid min-h-11 text-sm"
            disabled={!ready || busy || open}
            onClick={() => setOpen(true)}
          >
            <PlusCircle size={16} className="mr-1.5 inline" /> Record waste
          </button>
        </div>
      </header>
      <GovernedReviewCard entry="waste" />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {canReviewStock && (
          <Link to="/app/stock" className="font-semibold underline underline-offset-4">
            Review stock balances
          </Link>
        )}
        {canReviewExpiry && (
          <Link to="/app/expiry" className="font-semibold underline underline-offset-4">
            Review use-by dates
          </Link>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Waste records are observations, not stock movements. Costs are entered by staff, not
        verified invoices. No stock deduction, currency conversion or food-cost estimate is
        inferred. An authorised manager can separately review and post a stock deduction.
      </p>
      {notice && (
        <p role="status" className="surface p-3 text-sm">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {([7, 30, 90] as const).map((days) => (
          <button
            key={days}
            className={`btn-secondary min-h-11 px-3 text-sm ${period === days ? "border-primary text-primary" : ""}`}
            aria-pressed={period === days}
            disabled={busy}
            onClick={() => {
              setPeriod(days);
              setReason("");
              setPage(0);
            }}
          >
            {days} days
          </button>
        ))}
        <span className="text-xs text-muted-foreground">
          {from} to {today} · UK calendar days
        </span>
      </div>
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Waste period totals">
        {[
          ["Recorded waste entries", ready ? String(summary.entries) : "—"],
          ["Recorded GBP loss", ready ? money(summary.recordedGbp) : "—"],
          ["Cost not recorded in GBP", ready ? String(summary.unpriced) : "—"],
        ].map(([label, value]) => (
          <div key={label} className="surface p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-2 font-display text-2xl tabular-nums">{value}</p>
          </div>
        ))}
      </section>
      {ready && (
        <section className="grid gap-3 lg:grid-cols-2" aria-label="Waste analysis">
          <div className="surface space-y-2 p-4">
            <h2 className="font-display text-lg">Quantities by unit</h2>
            <p className="text-xs text-muted-foreground">
              Different units are never added together.
            </p>
            {summary.units.length === 0 && <p className="text-sm">No visible quantities.</p>}
            {summary.units.map(([unit, qty]) => (
              <div key={unit} className="flex justify-between gap-2 border-t border-border py-2">
                <span className="text-sm">{unit}</span>
                <strong className="tabular-nums">{quantity(qty)}</strong>
              </div>
            ))}
          </div>
          <div className="surface space-y-2 p-4">
            <h2 className="font-display text-lg">Reasons for waste</h2>
            <p className="text-xs text-muted-foreground">
              Ranked by recorded GBP cost, then entries.
            </p>
            {summary.reasons.length === 0 && <p className="text-sm">No visible waste reasons.</p>}
            {summary.reasons.map((row) => (
              <button
                key={row.reason}
                className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-left text-sm"
                onClick={() => {
                  setReason(row.reason);
                  setPage(0);
                }}
              >
                <span>
                  {row.reason} · {row.entries} entries
                </span>
                <span className="font-semibold">
                  {row.priced ? money(row.cost) : "Uncosted"} · {row.priced}/{row.entries} costed
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {open && (
        <section className="surface space-y-3 p-4 sm:p-5" aria-label="Record waste evidence">
          <h2 className="font-display text-xl">New waste entry</h2>
          <fieldset disabled={busy || pending !== null} className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["item", "Item", "text"],
                ["qty", "Quantity", "decimal"],
                ["unit", "Unit", "text"],
                ["cost", "Total recorded cost (£, optional)", "decimal"],
              ] as const
            ).map(([field, label, mode]) => (
              <label key={field} className="grid gap-1 text-sm">
                {label}
                <input
                  className="min-h-11 rounded-lg border border-border bg-card px-3"
                  value={form[field]}
                  inputMode={mode}
                  maxLength={field === "unit" ? 20 : mode === "decimal" ? 14 : 160}
                  onChange={(event) => setForm({ ...form, [field]: event.target.value })}
                />
              </label>
            ))}
            <label className="grid gap-1 text-sm">
              Reason
              <select
                className="min-h-11 rounded-lg border border-border bg-card px-3"
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              >
                <option value="">Choose reason</option>
                {WASTE_REASONS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Evidence note (required for Other)
              <textarea
                className="min-h-20 rounded-lg border border-border bg-card p-3"
                value={form.note}
                maxLength={1000}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
              />
            </label>
          </fieldset>
          <p className="text-xs text-muted-foreground">
            Enter a positive quantity and a unit. Use up to two decimal places. Leave cost blank
            when unknown; zero is a recorded zero cost.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-alert-solid min-h-11 px-4 text-sm"
              disabled={!ready || busy || (!pending && !parsed)}
              onClick={() => void save()}
            >
              {busy ? "Saving…" : pending ? "Retry same entry" : "Save evidence"}
            </button>
            <button
              className="btn-secondary min-h-11 px-4 text-sm"
              disabled={busy}
              onClick={() => {
                if (
                  pending &&
                  !window.confirm(
                    "Review the previous save in the register before creating another.",
                  )
                ) {
                  return;
                }
                setOpen(false);
                setPending(null);
                setForm(emptyForm);
              }}
            >
              Close
            </button>
          </div>
        </section>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3">
          <Search size={16} className="shrink-0 text-muted-foreground" />
          <input
            aria-label="Search waste records"
            className="w-full bg-transparent text-sm outline-none"
            placeholder="Item, reason, unit or note"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <select
            aria-label="Filter waste reason"
            className="min-h-11 rounded-lg border border-border bg-card px-3"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setPage(0);
            }}
          >
            <option value="">All reasons</option>
            {summary.reasons.map((row) => (
              <option key={row.reason} value={row.reason}>
                {row.reason}
              </option>
            ))}
          </select>
        </label>
      </div>
      <section className="surface overflow-hidden" aria-label="Waste evidence register">
        {loading ? (
          <p role="status" className="p-6 text-sm text-muted-foreground">
            <Loader2 size={16} className="mr-2 inline animate-spin" /> Loading waste evidence…
          </p>
        ) : !ready ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {loadError || "Refresh to verify waste evidence."}
          </p>
        ) : visible.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            No matching visible waste evidence. This does not establish zero physical waste.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((row) => {
              const cost = recordedGbp(row);
              return (
                <li key={row.id} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12">
                  <div className="min-w-0 break-words sm:col-span-2 lg:col-span-5">
                    <p className="font-semibold">{row.item}</p>
                    <p className="text-xs text-muted-foreground">{row.reason}</p>
                    {row.note && <p className="mt-1 text-xs">{row.note}</p>}
                  </div>
                  <div className="text-sm lg:col-span-2">
                    <p className="text-xs text-muted-foreground">Quantity</p>
                    {row.qty} {row.unit}
                  </div>
                  <div className="text-sm lg:col-span-2">
                    <p className="text-xs text-muted-foreground">Recorded cost</p>
                    {cost !== null
                      ? money(cost)
                      : row.cost_eur !== null || row.cost_gbp !== null
                        ? "Legacy/non-GBP"
                        : "Uncosted"}
                  </div>
                  <time
                    dateTime={row.logged_at}
                    className="text-xs text-muted-foreground lg:col-span-3"
                  >
                    {new Date(row.logged_at).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </time>
                  {canPostStock && (
                    <div className="sm:col-span-2 lg:col-span-12">
                      {reviewId === row.id ? (
                        <WasteStockPosting key={row.id} row={row} onClose={() => setReviewId("")} />
                      ) : (
                        <button
                          className="btn-secondary min-h-11 px-3 text-sm"
                          onClick={() => setReviewId(row.id)}
                        >
                          Review stock deduction
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {ready && (
        <nav
          className="flex flex-wrap items-center justify-between gap-2 text-sm"
          aria-label="Waste pages"
        >
          <span>
            {matches.length} matching records · Page {currentPage + 1} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              className="btn-secondary min-h-11 px-3"
              disabled={currentPage === 0 || busy}
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </button>
            <button
              className="btn-secondary min-h-11 px-3"
              disabled={currentPage + 1 >= pages || busy}
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </main>
  );
}
