import { GovernedReviewCard } from "@/components/GovernedReviewCard";
import { BusinessServicePrompt } from "@/components/BusinessServicePrompt";
import { SupplierDocumentReview } from "@/components/SupplierDocumentReview";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { canAccess, useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { Truck, CheckCircle2, AlertTriangle, Plus, Loader2 } from "lucide-react";
import { operationalDate } from "@/lib/operational-day";
import { readEvidencePages } from "@/lib/evidence-pages";
import {
  supplierCertificateState,
  matchesSupplier,
  type SupplierFilter,
  type SupplierDirectoryRow,
  confirmSupplierDirectoryRow,
  supplierReviewOrder,
  supplierReviewSummary,
  supplierReviewCsv,
  supplierRequestDraft,
  SUPPLIER_DIRECTORY_FIELDS,
} from "@/lib/supplier-directory";

export const Route = createFileRoute("/app/suppliers")({ component: SuppliersPage });

type Row = SupplierDirectoryRow;

function SuppliersPage() {
  const { user } = useAuth();
  if (
    !user?.organizationId ||
    user.serviceStatus !== "active" ||
    !canAccess(user.role, "suppliers", user.inspectorScopes)
  )
    return <p className="p-5">An authorised active supplier workspace is required.</p>;
  return (
    <SupplierWorkspace key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`} />
  );
}

function SupplierWorkspace() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const canManage = user?.role === "owner" || user?.role === "manager";
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SupplierFilter>("all");
  const [pageNumber, setPageNumber] = useState(0);
  const [reviewDate, setReviewDate] = useState({ today: "", horizon: "" });
  const requestId = useRef(0);
  const saving = useRef(false);
  const [pending, setPending] = useState<Omit<Row, "note"> | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    category: "",
    contact: "",
    email: "",
    phone: "",
    cert_expires_on: "",
  });

  const load = useCallback(async () => {
    const request = ++requestId.current;
    const isCurrent = () => request === requestId.current;
    setLoading(true);
    setLoadError(false);
    setRows([]);
    setPageNumber(0);
    try {
      if (!organizationId) throw new Error("Workspace required");
      const data = await readEvidencePages<unknown>(
        (from, to) =>
          supabase
            .from("suppliers")
            .select(SUPPLIER_DIRECTORY_FIELDS, { count: "exact" })
            .eq("organization_id", organizationId)
            .order("name")
            .order("id")
            .range(from, to),
        (row) => confirmSupplierDirectoryRow(row, organizationId).id,
        isCurrent,
      );
      if (!isCurrent()) return;
      const now = new Date();
      setReviewDate({
        today: operationalDate(now, "Europe/London"),
        horizon: operationalDate(now, "Europe/London", 30),
      });
      setRows(data.map((row) => confirmSupplierDirectoryRow(row, organizationId)));
    } catch {
      if (isCurrent()) setLoadError(true);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [organizationId]);
  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const add = async () => {
    if (!user || !organizationId || !canManage || loading || loadError || saving.current) return;
    if (!pending && !form.name.trim()) return;
    saving.current = true;
    setBusy(true);
    setErr(null);
    try {
      if (
        !pending &&
        form.cert_expires_on &&
        supplierCertificateState(form.cert_expires_on, reviewDate.today, reviewDate.horizon) ===
          "invalid"
      ) {
        setErr("Enter a valid certificate expiry date.");
        return;
      }
      const values = pending ?? {
        id: crypto.randomUUID(),
        created_by: user.id,
        organization_id: organizationId,
        location_id: user.locationId,
        name: form.name.trim(),
        category: form.category.trim() || null,
        contact: form.contact.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        cert_expires_on: form.cert_expires_on || null,
        status: "pending",
      };
      setPending(values);
      const result = await supabase
        .from("suppliers")
        .insert(values)
        .select(SUPPLIER_DIRECTORY_FIELDS)
        .single();
      // A timeout or duplicate key is ambiguous. Read only this exact scoped record.
      const readback =
        result.error || !result.data
          ? await supabase
              .from("suppliers")
              .select(SUPPLIER_DIRECTORY_FIELDS)
              .eq("organization_id", organizationId)
              .eq("id", values.id)
              .maybeSingle()
          : result;
      if (readback.error || !readback.data) throw new Error("Supplier creation not confirmed");
      const saved = confirmSupplierDirectoryRow(readback.data, organizationId);
      if (!Object.entries(values).every(([key, value]) => saved[key as keyof Row] === value))
        throw new Error("Supplier creation not confirmed");
      setPending(null);
      setForm({ name: "", category: "", contact: "", email: "", phone: "", cert_expires_on: "" });
      setOpen(false);
      await load();
    } catch {
      setErr("The supplier could not be confirmed. Refresh the directory before retrying.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const ready = !loading && !loadError;
  const summary = ready ? supplierReviewSummary(rows, reviewDate.today, reviewDate.horizon) : null;
  const matching = ready
    ? supplierReviewOrder(rows, reviewDate.today, reviewDate.horizon).filter((row) =>
        matchesSupplier(row, query, filter, reviewDate.today, reviewDate.horizon),
      )
    : [];
  const visible = matching.slice(pageNumber * 24, pageNumber * 24 + 24);

  return (
    <div className="space-y-6 p-4 md:p-8 lg:p-10">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="eyebrow">{"Supply chain"}</div>
          <h1 className="mt-1 text-3xl md:text-4xl">{"Suppliers"}</h1>
          <p className="mt-1 text-muted-foreground">
            Review suppliers and certificate expiry across your permitted workspace.
          </p>
        </div>
        {canManage && (
          <button
            disabled={!ready || busy || !!pending}
            onClick={() => setOpen((o) => !o)}
            className="btn-alert-solid text-sm inline-flex items-center gap-2"
          >
            <Plus size={14} /> {"New"}
          </button>
        )}
      </div>

      <GovernedReviewCard entry="suppliers" />
      {err && (
        <p role="alert" className="surface p-4 text-sm text-destructive">
          {err}
        </p>
      )}
      {pending && (
        <p role="alert" className="surface p-4 text-sm">
          Supplier save not confirmed (reference {pending.id}). Retry uses the same record ID and
          original details; no second supplier is created.
        </p>
      )}
      {open && canManage && (
        <div className="surface p-5 space-y-3">
          <fieldset disabled={busy || !!pending} className="grid md:grid-cols-6 gap-3">
            <input
              aria-label="Supplier name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={"Name"}
              className="md:col-span-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              aria-label="Supplier category"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              placeholder={"Category"}
              className="md:col-span-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              aria-label="Contact name"
              value={form.contact}
              onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
              placeholder={"Contact"}
              className="md:col-span-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              aria-label="Contact email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="Email"
              className="md:col-span-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              aria-label="Contact phone"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder={"Phone"}
              className="md:col-span-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              type="date"
              aria-label="Recorded certificate expiry"
              value={form.cert_expires_on}
              onChange={(e) => setForm((f) => ({ ...f, cert_expires_on: e.target.value }))}
              placeholder={"Cert."}
              className="md:col-span-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
          </fieldset>
          <button
            onClick={() => void add()}
            disabled={busy || !ready || (!pending && !form.name.trim())}
            className="btn-alert-solid text-sm md:col-span-6 inline-flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            {pending ? "Retry same supplier" : "Save"}
          </button>
          <p className="md:col-span-6 text-xs text-muted-foreground">
            New suppliers enter pending review; a recorded expiry date is not source verification.
          </p>
        </div>
      )}

      {summary && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["Visible suppliers", summary.visible],
            ["Pending review", summary.pending],
            ["Certificate needs review", summary.certificateReview],
          ].map(([label, count]) => (
            <div className="surface p-4" key={label}>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="text-2xl font-semibold">{count}</p>
            </div>
          ))}
        </div>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {draft && canManage && (
        <section className="surface space-y-3 p-4" aria-label="Supplier evidence request draft">
          <h2 className="font-semibold">Review supplier request</h2>
          <textarea
            readOnly
            aria-label="Supplier evidence request"
            value={draft}
            rows={9}
            className="w-full rounded-lg border border-border bg-card p-3 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-secondary min-h-11"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(draft);
                  setNotice("Draft copied. Review before sending.");
                } catch {
                  setNotice("Copy unavailable. Select the draft text manually.");
                }
              }}
            >
              Copy draft
            </button>
            <button className="btn-secondary min-h-11" onClick={() => setDraft(null)}>
              Close draft
            </button>
          </div>
        </section>
      )}
      <section aria-label="Find suppliers" className="surface space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm font-semibold">
            Search suppliers
            <input
              type="search"
              value={query}
              disabled={!ready}
              onChange={(event) => {
                setQuery(event.target.value);
                setPageNumber(0);
              }}
              placeholder="Name, category or contact"
              className="mt-1 min-h-11 w-full rounded-lg border border-border bg-card px-3"
            />
          </label>
          <label className="text-sm font-semibold">
            Review filter
            <select
              value={filter}
              disabled={!ready}
              onChange={(event) => {
                setFilter(event.target.value as SupplierFilter);
                setPageNumber(0);
              }}
              className="mt-1 block min-h-11 rounded-lg border border-border bg-card px-3"
            >
              <option value="all">All suppliers</option>
              <option value="pending">Pending review</option>
              <option value="needs-review">Certificate needs review</option>
            </select>
          </label>
          <button
            type="button"
            disabled={loading || busy}
            onClick={() => void load()}
            className="btn-secondary min-h-11"
          >
            Refresh directory
          </button>
          {canManage && (
            <button
              type="button"
              disabled={!ready || !matching.length}
              className="btn-secondary min-h-11"
              onClick={() => {
                if (!organizationId || !ready) return;
                const url = URL.createObjectURL(
                  new Blob(
                    [
                      supplierReviewCsv(
                        matching,
                        organizationId,
                        reviewDate.today,
                        reviewDate.horizon,
                      ),
                    ],
                    { type: "text/csv;charset=utf-8" },
                  ),
                );
                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = "supplier-review-" + reviewDate.today + ".csv";
                anchor.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              Download filtered review CSV
            </button>
          )}
        </div>
        {ready && (
          <p role="status" className="text-xs text-muted-foreground">
            {matching.length} matching of {rows.length} visible suppliers · {reviewDate.today} ·
            Europe/London
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Certificate status reflects recorded dates only. Verify the source before relying on a
          supplier approval.
        </p>
      </section>

      {loading ? (
        <div className="surface p-10 text-center text-sm text-muted-foreground">
          <Loader2 size={16} className="inline animate-spin mr-2" />
          {"Loading…"}
        </div>
      ) : loadError ? (
        <p role="alert" className="surface p-4 text-sm">
          Supplier evidence is unavailable or exceeds the review limit. Refresh to retry.
        </p>
      ) : matching.length === 0 ? (
        <div className="surface p-10 text-center text-sm text-muted-foreground">
          {rows.length === 0 ? "No visible suppliers." : "No suppliers match these filters."}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((s) => {
            const certificate = supplierCertificateState(
              s.cert_expires_on,
              reviewDate.today,
              reviewDate.horizon,
            );
            return (
              <div key={s.id} className="surface p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-9 w-9 rounded-lg bg-primary/10 text-primary grid place-items-center shrink-0">
                      <Truck size={16} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg leading-tight truncate">{s.name}</h3>
                      <div className="text-xs text-muted-foreground">
                        {s.category ?? "Uncategorised"}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase shrink-0 ${
                      s.status === "approved"
                        ? "bg-success/15 text-success"
                        : "bg-amber-500/20 text-amber-700"
                    }`}
                  >
                    {s.status === "approved" ? (
                      <CheckCircle2 size={10} />
                    ) : (
                      <AlertTriangle size={10} />
                    )}{" "}
                    {s.status}
                  </span>
                </div>
                <dl className="mt-4 space-y-1 text-xs">
                  {s.contact && (
                    <div className="flex gap-2">
                      <dt className="text-muted-foreground w-16">{"Contact"}</dt>
                      <dd>{s.contact}</dd>
                    </div>
                  )}
                  {s.email && (
                    <div className="flex gap-2">
                      <dt className="text-muted-foreground w-16">Email</dt>
                      <dd className="truncate">{s.email}</dd>
                    </div>
                  )}
                  {s.phone && (
                    <div className="flex gap-2">
                      <dt className="text-muted-foreground w-16">{"Phone"}</dt>
                      <dd>{s.phone}</dd>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <dt className="w-16 text-muted-foreground">Expiry</dt>
                    <dd>{s.cert_expires_on || "Not recorded"}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-16 text-muted-foreground">Review</dt>
                    <dd className={certificate === "later" ? "" : "font-semibold"}>
                      {certificateLabels[certificate]}
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 text-xs text-muted-foreground break-all">Reference: {s.id}</p>
                {canManage && (
                  <button
                    type="button"
                    className="btn-secondary mt-3 min-h-11 w-full"
                    onClick={() => {
                      setDraft(supplierRequestDraft(s));
                      setNotice("");
                    }}
                  >
                    Prepare evidence request
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {ready && matching.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-secondary min-h-11"
            disabled={pageNumber === 0}
            onClick={() => setPageNumber((value) => value - 1)}
          >
            Previous
          </button>
          <span className="text-sm">
            Page {pageNumber + 1} of {Math.ceil(matching.length / 24)}
          </span>
          <button
            type="button"
            className="btn-secondary min-h-11"
            disabled={(pageNumber + 1) * 24 >= matching.length}
            onClick={() => setPageNumber((value) => value + 1)}
          >
            Next
          </button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Supplier records are retained in this directory to preserve traceability. Use the document
        review below to inspect supporting evidence.
      </p>
      <SupplierDocumentReview />
      <BusinessServicePrompt
        services={["suppliers", "craftvaro", "insure360"]}
        title="Source, maintain and protect"
      />
    </div>
  );
}

const certificateLabels = {
  missing: "Expiry not recorded",
  invalid: "Invalid expiry date",
  expired: "Recorded expiry passed",
  expiring: "Expires within 30 days",
  later: "Recorded expiry beyond 30 days",
} as const;
