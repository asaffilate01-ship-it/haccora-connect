import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDate } from "@/lib/operational-day";
import { supplierDocumentFlags, type SupplierDocument } from "@/lib/supplier-document-review";

export function SupplierDocumentReview() {
  const copy = enCopy;
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const locationId = user?.locationId;
  const identity = `${user?.id}:${organizationId}:${locationId}:${user?.role}`;
  const active = useRef(identity);
  const generation = useRef(0);
  useLayoutEffect(() => {
    active.current = identity;
    return () => {
      active.current = "";
      generation.current += 1;
    };
  }, [identity]);
  const [rows, setRows] = useState<SupplierDocument[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState("");
  const [reviewDate, setReviewDate] = useState({ today: "", horizon: "" });
  const load = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true);
    setError(false);
    setLoaded("");
    try {
      if (!organizationId) throw Error("Workspace required");
      const isCurrent = () => version === generation.current && active.current === identity;
      const documents = await readEvidencePages<SupplierDocument>(
        (from, to) => {
          let request = supabase
            .from("documents")
            .select("id,title,expires_at,issued_on,version,storage_path,file_url", {
              count: "exact",
            })
            .eq("organization_id", organizationId)
            .eq("category", "supplier")
            .is("archived_at", null);
          if (locationId) request = request.eq("location_id", locationId);
          return request.order("created_at", { ascending: false }).order("id").range(from, to);
        },
        (row) => row.id,
        isCurrent,
      );
      if (!isCurrent()) return;
      const now = new Date();
      setReviewDate({
        today: operationalDate(now, "Europe/London"),
        horizon: operationalDate(now, "Europe/London", 30),
      });
      setRows(documents);
      setPage(0);
      setLoaded(identity);
    } catch {
      if (version === generation.current && active.current === identity) setError(true);
    } finally {
      if (version === generation.current && active.current === identity) setLoading(false);
    }
  }, [identity, organizationId, locationId]);
  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);
  const ready = !loading && !error && loaded === identity;
  const reviewed = useMemo(
    () =>
      rows.map((row) => ({
        row,
        flags: supplierDocumentFlags(row, reviewDate.today, reviewDate.horizon),
      })),
    [rows, reviewDate],
  );
  const search = query.trim().toLowerCase();
  const matches = reviewed.filter(
    ({ row, flags }) =>
      (row.title.toLowerCase().includes(search) || row.id.toLowerCase().includes(search)) &&
      (filter === "all" ||
        (filter === "flagged" ? flags.length > 0 : flags.some((flag) => flag === filter))),
  );
  const pageSize = 50;
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  return (
    <section className="surface p-5 space-y-4" aria-label={copy.title}>
      <h2 className="text-xl font-bold">{copy.title}</h2>
      <p className="text-sm text-muted-foreground">{copy.description}</p>
      <div className="flex flex-wrap gap-3 items-center">
        <label className="grid gap-1 text-sm">
          Search documents
          <input
            type="search"
            value={query}
            placeholder="Title or reference"
            className="min-h-11 border rounded-lg px-3"
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Review filter
          <select
            value={filter}
            className="min-h-11 border rounded-lg px-3"
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(0);
            }}
          >
            <option value="all">All documents</option>
            <option value="flagged">Any metadata flag</option>
            {Object.entries(copy.flags).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          className="min-h-11 border rounded-lg px-4"
        >
          {copy.refresh}
        </button>
        <button
          type="button"
          disabled={loading || page === 0}
          onClick={() => setPage(page - 1)}
          className="min-h-11 border rounded-lg px-4"
        >
          {copy.previous}
        </button>
        <span aria-live="polite">
          {ready && `Page ${page + 1} of ${pageCount} · ${matches.length} results`}
        </span>
        <button
          type="button"
          disabled={!ready || page + 1 >= pageCount}
          onClick={() => setPage(page + 1)}
          className="min-h-11 border rounded-lg px-4"
        >
          {copy.next}
        </button>
        <Link to="/app/documents" className="min-h-11 inline-flex items-center underline">
          {copy.documents}
        </Link>
      </div>
      {error ? (
        <p role="alert">{copy.error}</p>
      ) : !ready ? (
        <p role="status">{copy.loading}</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {copy.asof} {reviewDate.today} · Europe/London
          </p>
          {rows.length === 0 ? (
            <p>{copy.empty}</p>
          ) : !matches.length ? (
            <p>No supplier documents match your search and filter.</p>
          ) : (
            <ul className="divide-y divide-border">
              {matches.slice(page * pageSize, (page + 1) * pageSize).map(({ row, flags }) => {
                return (
                  <li key={row.id} className="py-4 space-y-2">
                    <h3 className="font-semibold break-words">{row.title}</h3>
                    <p className="text-xs text-muted-foreground break-all">
                      {copy.reference}: {row.id} · {copy.expires}: {row.expires_at || "—"}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {flags.length ? (
                        flags.map((flag) => (
                          <span key={flag} className="border rounded px-2 py-1 text-sm">
                            {copy.flags[flag]}
                          </span>
                        ))
                      ) : (
                        <span>{copy.noFlags}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

const enCopy = {
  title: "Supplier document review",
  description:
    "Review recorded metadata before approving evidence. Source contents, malware status and supplier identity are not verified here. Missing expiry dates may need clarification rather than renewal. Open the document register to find the title and inspect its source.",
  refresh: "Refresh review",
  previous: "Previous",
  next: "Next",
  documents: "Open document register",
  error: "Supplier documents could not be loaded. Select a workspace and retry.",
  loading: "Loading supplier documents…",
  asof: "Reviewed against date",
  empty: "No active supplier documents in this workspace.",
  reference: "Reference",
  expires: "Expiry",
  noFlags: "No metadata flags; source review still required.",
  flags: {
    "missing-source": "No usable source recorded",
    "missing-expiry": "Expiry not recorded",
    "invalid-date": "Invalid date",
    expired: "Recorded expiry has passed",
    expiring: "Expires today or within 30 days",
    "future-issued": "Issue date is in the future",
    "date-order": "Issue date is after expiry",
    "missing-version": "Version not recorded",
  },
};
