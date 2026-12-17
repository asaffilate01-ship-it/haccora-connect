import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { readEvidencePages } from "@/lib/evidence-pages";
import {
  validateSite,
  validateSiteCounts,
  siteReviewCsv,
  type Site,
  type SiteReview,
} from "@/lib/site-evidence-review";
import { ukInspectionPeriod } from "../../supabase/functions/_shared/inspection-period";

const PAGE_SIZE = 5;
export function MultiSiteEvidenceReview({ from, to }: { from: string; to: string }) {
  const { user } = useAuth();
  if (
    !user?.organizationId ||
    user.serviceStatus !== "active" ||
    !["owner", "manager"].includes(user.role)
  )
    return null;
  return (
    <SiteReviewPanel
      key={JSON.stringify([user.id, user.organizationId, user.role, from, to])}
      organizationId={user.organizationId}
      from={from}
      to={to}
    />
  );
}
function SiteReviewPanel({
  organizationId,
  from,
  to,
}: {
  organizationId: string;
  from: string;
  to: string;
}) {
  const [sites, setSites] = useState<Site[]>([]);
  const [directoryStatus, setDirectoryStatus] = useState<"loading" | "ready" | "error">("loading");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<SiteReview[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready">("idle");
  const [revision, setRevision] = useState(0);
  const directoryRequest = useRef(0);
  const reviewRequest = useRef(0);
  const refresh = useCallback(() => {
    setDirectoryStatus("loading");
    setRows([]);
    setStatus("idle");
    setPage(0);
    setRevision((value) => value + 1);
  }, []);
  useEffect(() => {
    const request = ++directoryRequest.current;
    const current = () => request === directoryRequest.current;
    setDirectoryStatus("loading");
    setSites([]);
    void (async () => {
      try {
        ukInspectionPeriod(from, to);
        const data = await readEvidencePages<unknown>(
          (first, last) =>
            supabase
              .from("locations")
              .select("id,organization_id,name,is_active", { count: "exact" })
              .eq("organization_id", organizationId)
              .eq("is_active", true)
              .order("name")
              .order("id")
              .range(first, last),
          (row) => validateSite(row, organizationId).id,
          current,
        );
        if (current()) {
          setSites(data.map((row) => validateSite(row, organizationId)));
          setDirectoryStatus("ready");
        }
      } catch {
        if (current()) setDirectoryStatus("error");
      }
    })();
    return () => {
      directoryRequest.current += 1;
    };
  }, [organizationId, from, to, revision]);
  useEffect(() => {
    const request = ++reviewRequest.current;
    const current = () => request === reviewRequest.current;
    setStatus("idle");
    setRows([]);
    if (directoryStatus !== "ready") return;
    setStatus("loading");
    void (async () => {
      const period = ukInspectionPeriod(from, to);
      const visible = sites.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      const review = await Promise.all(
        visible.map(async (site) => {
          try {
            const checks = () =>
              supabase
                .from("checks")
                .select("id", { count: "exact", head: true })
                .eq("organization_id", organizationId)
                .eq("location_id", site.id);
            const temps = () =>
              supabase
                .from("temperature_logs")
                .select("id", { count: "exact", head: true })
                .eq("organization_id", organizationId)
                .eq("location_id", site.id)
                .gte("logged_at", period.start)
                .lt("logged_at", period.end);
            const results = await Promise.all([
              checks()
                .eq("status", "completed")
                .gte("completed_at", period.start)
                .lt("completed_at", period.end),
              checks().eq("status", "pending"),
              temps(),
              temps().eq("status", "out_of_range"),
            ]);
            if (results.some((result) => result.error)) throw new Error("Evidence unavailable");
            return {
              site,
              evidence: validateSiteCounts(
                site,
                results.map((result) => result.count),
              ),
            };
          } catch {
            return { site, evidence: null };
          }
        }),
      );
      if (current()) {
        setRows(review);
        setStatus("ready");
      }
    })();
    return () => {
      reviewRequest.current += 1;
    };
  }, [directoryStatus, sites, page, organizationId, from, to]);
  const download = () => {
    if (status !== "ready" || directoryStatus !== "ready" || !rows.length) return;
    const url = URL.createObjectURL(
      new Blob([siteReviewCsv(rows, from, to)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "haccora-premises-review-" + to + "-page-" + (page + 1) + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section
      aria-label="Multi-premises evidence review"
      className="surface min-w-0 space-y-4 p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Premises evidence comparison</h2>
          <p className="text-sm text-muted-foreground">
            Visible active sites · {from} to {to} (UK dates). Pending checks include all dates.
          </p>
        </div>
        <button type="button" onClick={refresh} className="btn-secondary min-h-11">
          Refresh premises
        </button>
      </div>
      {directoryStatus === "error" ? (
        <p role="alert">Premises directory or reporting dates could not be verified.</p>
      ) : directoryStatus === "loading" || status !== "ready" ? (
        <p role="status">Loading visible premises evidence…</p>
      ) : (
        <>
          <p role="status" className="text-sm text-muted-foreground">
            {sites.length} visible active premises · {rows.length} shown on this page
          </p>
          {!rows.length && <p>No active premises returned for this workspace.</p>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rows.map(({ site, evidence }) => (
              <article
                key={site.id}
                className="min-w-0 rounded-xl border border-border p-4 space-y-2"
              >
                <h3 className="break-words font-semibold">{site.name}</h3>
                {evidence ? (
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt>Completed checks</dt>
                      <dd>{evidence.checksCompleted}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Pending checks</dt>
                      <dd>{evidence.checksPending}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Temperature records</dt>
                      <dd>{evidence.temperatureRecords}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Out of range</dt>
                      <dd>{evidence.temperatureExceptions}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-sm" role="status">
                    Evidence unavailable — counts withheld.
                  </p>
                )}
              </article>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="btn-secondary min-h-11"
              disabled={page === 0}
              onClick={() => {
                setRows([]);
                setStatus("loading");
                setPage(page - 1);
              }}
            >
              Previous
            </button>
            <button
              className="btn-secondary min-h-11"
              disabled={(page + 1) * PAGE_SIZE >= sites.length}
              onClick={() => {
                setRows([]);
                setStatus("loading");
                setPage(page + 1);
              }}
            >
              Next
            </button>
            <button className="btn-secondary min-h-11" disabled={!rows.length} onClick={download}>
              Download this page CSV
            </button>
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Counts are a review of records visible under your access, not a certification or compliance
        rating. The separate PDF export remains workspace-wide.
      </p>
    </section>
  );
}
