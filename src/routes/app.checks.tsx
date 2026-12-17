import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { canAccess, useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { CheckCircle2, Clock, PlusCircle, Loader2, RefreshCw } from "lucide-react";
import {
  CHECK_KINDS,
  matchesCheckSubmission,
  mayCompleteCheck,
  parseCheckDraft,
  verifyCheckRecord,
  type CheckRecord,
  type CheckScope,
} from "../../shared/check-evidence";
import { operationalDay } from "@/lib/operational-day";

export const Route = createFileRoute("/app/checks")({ component: ChecksPage });

const COLUMNS =
  "id,organization_id,location_id,user_id,title,kind,status,note,created_at,completed_at,idempotency_key";
const PAGE_SIZE = 50;

function ChecksPage() {
  const { user } = useAuth();
  if (
    !user?.organizationId ||
    !user.locationId ||
    !canAccess(user.role, "checks", user.inspectorScopes)
  ) {
    return <p className="p-5 text-sm">Select an authorised premises to review checks.</p>;
  }
  return (
    <SiteChecks
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`}
      scope={{ organizationId: user.organizationId, locationId: user.locationId }}
      actor={user.id}
      writable={user.role !== "inspector" && user.serviceStatus === "active"}
    />
  );
}

function SiteChecks({
  scope,
  actor,
  writable,
}: {
  scope: CheckScope;
  actor: string;
  writable: boolean;
}) {
  const { organizationId, locationId } = scope;
  const [rows, setRows] = useState<CheckRecord[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [completedToday, setCompletedToday] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState("opening");
  const [filter, setFilter] = useState<"all" | "pending" | "done">("pending");
  const [page, setPage] = useState(0);
  const [uncertain, setUncertain] = useState(false);
  const request = useRef(0);
  const action = useRef(false);
  const pending = useRef<{ id: string; draft: ReturnType<typeof parseCheckDraft> } | null>(null);
  const active = useRef(true);

  const load = useCallback(async () => {
    const version = ++request.current;
    setLoading(true);
    setLoadError(false);
    setRows([]);
    setTotal(null);
    setCompletedToday(null);
    try {
      const day = operationalDay(new Date(), "Europe/London");
      let list = supabase
        .from("checks")
        .select(COLUMNS, { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId);
      if (filter !== "all") list = list.eq("status", filter === "done" ? "completed" : "pending");
      const [result, today] = await Promise.all([
        list
          .order("created_at", { ascending: false })
          .order("id")
          .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1),
        supabase
          .from("checks")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("status", "completed")
          .gte("completed_at", day.start)
          .lt("completed_at", day.end),
      ]);
      if (request.current !== version) return;
      if (
        result.error ||
        today.error ||
        !Array.isArray(result.data) ||
        result.count === null ||
        today.count === null ||
        !Number.isSafeInteger(result.count) ||
        result.count < 0 ||
        !Number.isSafeInteger(today.count) ||
        today.count < 0 ||
        result.data.length !== Math.max(0, Math.min(PAGE_SIZE, result.count - page * PAGE_SIZE))
      ) {
        throw new Error("Incomplete checks");
      }
      const verified = result.data.map((row) =>
        verifyCheckRecord(row, { organizationId, locationId }),
      );
      if (new Set(verified.map((row) => row.id)).size !== verified.length)
        throw new Error("Repeated check");
      setRows(verified);
      setTotal(result.count);
      setCompletedToday(today.count);
    } catch {
      if (request.current === version) setLoadError(true);
    } finally {
      if (request.current === version) setLoading(false);
    }
  }, [organizationId, locationId, page, filter]);
  const invalidate = useCallback(() => {
    active.current = false;
    request.current++;
  }, []);
  useEffect(() => {
    active.current = true;
    void load();
    return invalidate;
  }, [load, invalidate]);

  const add = async () => {
    if (!writable || action.current || loading || loadError) return;
    try {
      pending.current ??= { id: crypto.randomUUID(), draft: parseCheckDraft(title, kind, note) };
    } catch {
      setNotice("Enter a check title (up to 160 characters) and optional note (up to 500).");
      return;
    }
    action.current = true;
    setBusy(true);
    setNotice("");
    const { id, draft } = pending.current;
    const expected = {
      id,
      user_id: actor,
      ...draft,
      status: "pending",
      completed_at: null,
      idempotency_key: id,
    };
    const read = () =>
      supabase
        .from("checks")
        .select(COLUMNS)
        .eq("id", id)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .maybeSingle();
    try {
      // Retry the identical request; a committed record must be read back before clearing the draft.
      const previous = await read();
      if (previous.error) throw new Error("Read unavailable");
      let row = previous.data;
      if (!row) {
        const inserted = await supabase
          .from("checks")
          .insert({
            ...expected,
            organization_id: organizationId,
            location_id: locationId,
          })
          .select(COLUMNS)
          .single();
        if (inserted.error) {
          const recovered = await read();
          if (recovered.error) throw new Error("Write outcome unknown");
          row = recovered.data;
        } else row = inserted.data;
      }
      if (!matchesCheckSubmission(row, scope, expected)) throw new Error("Write outcome unknown");
      pending.current = null;
      if (!active.current) return;
      setUncertain(false);
      setTitle("");
      setNote("");
      setNotice("Check saved to the selected premises.");
      await load();
    } catch {
      if (!active.current) return;
      setUncertain(true);
      setNotice(
        "Saving could not be confirmed. Retry the same draft to reconcile it; do not enter it again.",
      );
    } finally {
      action.current = false;
      if (active.current) setBusy(false);
    }
  };

  const complete = async (row: CheckRecord) => {
    if (
      action.current ||
      loading ||
      loadError ||
      uncertain ||
      !mayCompleteCheck(row, scope, actor, writable)
    )
      return;
    action.current = true;
    setBusy(true);
    setNotice("");
    try {
      const completedAt = new Date().toISOString();
      const result = await supabase
        .from("checks")
        .update({ status: "completed", completed_at: completedAt })
        .eq("id", row.id)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("user_id", actor)
        .eq("status", "pending")
        .is("completed_at", null)
        .select(COLUMNS)
        .maybeSingle();
      if (
        result.error ||
        !matchesCheckSubmission(result.data, scope, {
          id: row.id,
          user_id: actor,
          status: "completed",
        })
      )
        throw new Error("Completion not confirmed");
      if (active.current) setNotice("Completion confirmed.");
    } catch {
      if (active.current)
        setNotice(
          "Completion could not be confirmed. Review the refreshed record before retrying.",
        );
    } finally {
      action.current = false;
      if (active.current) {
        await load();
        setBusy(false);
      }
    }
  };

  const locked = busy || uncertain || loading || loadError;
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pb-24 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl">Daily checks</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {completedToday === null
              ? "Completion evidence unavailable"
              : `${completedToday} completed today (UK time)`}{" "}
            · selected premises
          </p>
        </div>
        <button
          type="button"
          disabled={busy || loading}
          onClick={() => void load()}
          className="btn-secondary min-h-11 inline-flex items-center gap-2"
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </header>
      {writable && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
          className="surface space-y-3 p-4 md:p-5"
        >
          <h2 className="text-lg font-bold">Create a check</h2>
          <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
            <label className="grid gap-1 text-sm font-medium">
              Category
              <select
                value={kind}
                disabled={locked}
                onChange={(event) => setKind(event.target.value)}
                className="min-h-12 rounded-lg border border-input bg-card px-3"
              >
                {CHECK_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Check title
              <input
                value={title}
                disabled={locked}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={160}
                className="min-h-12 min-w-0 rounded-lg border border-input bg-card px-3"
                placeholder="e.g. Opening inspection"
                required
              />
            </label>
          </div>
          <label className="grid gap-1 text-sm font-medium">
            Evidence note (optional)
            <textarea
              value={note}
              disabled={locked}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={2}
              className="rounded-lg border border-input bg-card p-3"
            />
          </label>
          <button
            type="submit"
            disabled={busy || loading || loadError || (!uncertain && !title.trim())}
            className="btn-primary min-h-12 inline-flex items-center gap-2"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={16} />}
            {uncertain ? "Reconcile same draft" : "Add check"}
          </button>
        </form>
      )}
      {notice && (
        <p role="status" className="surface p-4 text-sm">
          {notice}
        </p>
      )}
      {loadError && (
        <p role="alert" className="surface p-4 text-sm text-destructive">
          Check evidence could not be verified. Refresh to continue.
        </p>
      )}
      <div className="flex flex-wrap gap-2" aria-label="Filter checks">
        {(["pending", "done", "all"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            disabled={busy}
            onClick={() => {
              setFilter(value);
              setPage(0);
            }}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium ${filter === value ? "bg-foreground text-background" : "bg-card"}`}
          >
            {value === "pending" ? "Pending" : value === "done" ? "Completed" : "All"}
          </button>
        ))}
      </div>
      <section className="surface overflow-hidden" aria-busy={loading}>
        {loading ? (
          <p role="status" className="p-5">
            Loading checks…
          </p>
        ) : loadError ? null : rows.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">
            No matching records at this premises on this page.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 p-4">
                {row.status === "completed" ? (
                  <CheckCircle2 className="text-success" size={23} />
                ) : (
                  <Clock className="text-muted-foreground" size={23} />
                )}
                <div className="min-w-0 flex-1 break-words">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    {row.kind} · {row.status}
                  </p>
                  <h3 className="font-medium">{row.title}</h3>
                  {row.note && <p className="text-sm text-muted-foreground">{row.note}</p>}
                  <p className="text-xs text-muted-foreground">
                    {new Date(row.completed_at ?? row.created_at).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </p>
                </div>
                {mayCompleteCheck(row, scope, actor, writable) && (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => void complete(row)}
                    className="btn-primary min-h-12"
                  >
                    Complete
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {total !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 text-sm">
            <span>
              {total} matching records · page {page + 1}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary min-h-11"
                disabled={busy || page === 0}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-secondary min-h-11"
                disabled={busy || (page + 1) * PAGE_SIZE >= total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Only the original recorder can complete their pending check here. A completed record is
        evidence, not a certification of compliance.
      </p>
    </div>
  );
}
