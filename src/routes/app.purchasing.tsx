import { BuyerUpdates } from "@/components/VendorOrders";
import { SupplierWhatsApp } from "@/components/SupplierWhatsApp";
import { SupplierRecord } from "@/components/SupplierRecord";
import { ItemisedDraft } from "@/components/ItemisedDraft";
import { GovernedReviewCard } from "@/components/GovernedReviewCard";
import { BusinessServicePrompt } from "@/components/BusinessServicePrompt";
import { PurchaseOrderReview } from "@/components/PurchaseOrderReview";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { canAccess, useAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { operationalDate } from "@/lib/operational-day";
import {
  PO_PAGE_SIZE,
  PO_STATUSES,
  confirmsPurchaseWrite,
  parsePurchaseTotal,
  validPurchaseDate,
  verifyPurchaseOrder,
  verifyPurchasePage,
  type PurchaseOrder,
  type PurchaseScope,
  type POStatus,
} from "@/lib/purchase-order-evidence";
import { supabase } from "@/integrations/supabase/haccora-client";
import { ShoppingCart, PlusCircle, Loader2 } from "lucide-react";

export const Route = createFileRoute("/app/purchasing")({
  component: PurchasingPage,
});

const fields =
  "id,organization_id,location_id,created_by,po_number,supplier,status,total_eur,line_count,expected_date,created_at,updated_at";
const emptyForm = { supplier: "", total: "", eta: "" };
const labels: Record<POStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  partial: "Partial (recorded)",
  received: "Received (recorded)",
  rejected: "Rejected (recorded)",
};
const money = (value: number) =>
  value.toLocaleString("en-GB", { style: "currency", currency: "GBP" });

type Draft = {
  id: string;
  organization_id: string;
  location_id: string;
  created_by: string;
  po_number: string;
  supplier: string;
  total_eur: number;
  line_count: number;
  expected_date: string | null;
  status: "draft";
};

type Workspace = PurchaseScope & {
  userId: string;
  canDraft: boolean;
  canApprove: boolean;
  canLink: boolean;
  canReviewReceipts: boolean;
};

function PurchasingPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId) {
    return <p className="p-5 text-sm">Select an authorised kitchen to review purchase orders.</p>;
  }
  const canApprove =
    ["owner", "manager"].includes(user.role) &&
    can(user.role, "purchasing.approvePO", user.actionPermissions);
  const canLink =
    ["owner", "manager", "chef"].includes(user.role) &&
    can(user.role, "purchasing.receive", user.actionPermissions);
  return (
    <SitePurchasing
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}:${canApprove}:${canLink}`}
      organizationId={user.organizationId}
      locationId={user.locationId}
      userId={user.id}
      canDraft={canApprove || canLink}
      canApprove={canApprove}
      canLink={canLink}
      canReviewReceipts={canAccess(user.role, "goodsin", user.inspectorScopes)}
    />
  );
}

function SitePurchasing({
  organizationId,
  locationId,
  userId,
  canDraft,
  canApprove,
  canLink,
  canReviewReceipts,
}: Workspace) {
  const [rows, setRows] = useState<PurchaseOrder[]>([]);
  const [filter, setFilter] = useState<"all" | POStatus>("all");
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [pending, setPending] = useState<Draft | null>(null);
  const [review, setReview] = useState<PurchaseOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);
  const mounted = useRef(false);
  const lock = useRef(false);
  const scope = { organizationId, locationId };
  const key = `${filter}:${page}`;
  const offset = page * PO_PAGE_SIZE;
  const ready = !loading && !error && loadedKey === key;

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setError("");
    setLoadedKey("");
    setRows([]);
    try {
      let query = supabase
        .from("purchase_orders")
        .select(fields, { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId);
      if (filter !== "all") query = query.eq("status", filter);
      const result = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + PO_PAGE_SIZE - 1);
      if (request !== requestId.current) return;
      if (result.status === 416 && page > 0) {
        setPage(0);
        return;
      }
      if (result.error || result.count === null) throw new Error("Orders unavailable");
      if (page > 0 && offset >= result.count) {
        setPage(0);
        return;
      }
      setRows(
        verifyPurchasePage(result.data, result.count, { organizationId, locationId }, page, filter),
      );
      setTotal(result.count);
      setLoadedKey(key);
    } catch {
      if (request === requestId.current) {
        setError("Purchase order evidence unavailable. Refresh before relying on this register.");
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [organizationId, locationId, filter, page, offset, key]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    void load();
    const refresh = () => {
      if (!lock.current) void load();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      requestId.current += 1;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [load]);

  const amount = parsePurchaseTotal(form.total);
  const validForm =
    !!form.supplier.trim() &&
    form.supplier.trim().length <= 160 &&
    amount !== null &&
    (!form.eta || validPurchaseDate(form.eta));

  const save = async () => {
    if (!canDraft || !ready || lock.current || !validForm || amount === null) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const id = pending?.id ?? crypto.randomUUID();
      const values: Draft = pending ?? {
        id,
        organization_id: organizationId,
        location_id: locationId,
        created_by: userId,
        po_number: `PO-${operationalDate(new Date(), "Europe/London").slice(0, 4)}-${id}`,
        supplier: form.supplier.trim(),
        total_eur: amount,
        line_count: 0,
        expected_date: form.eta || null,
        status: "draft",
      };
      setPending(values);
      const result = await supabase
        .from("purchase_orders")
        .insert(values)
        .select(fields)
        .maybeSingle();
      let saved = result.data;
      if (result.error || !saved) {
        const prior = await supabase
          .from("purchase_orders")
          .select(fields)
          .eq("id", values.id)
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("created_by", userId)
          .maybeSingle();
        if (prior.error) throw prior.error;
        saved = prior.data;
      }
      if (!confirmsPurchaseWrite(saved, values)) throw new Error("Draft save unconfirmed");
      verifyPurchaseOrder(saved, scope);
      if (mounted.current) {
        setShowForm(false);
        setPending(null);
        setForm(emptyForm);
        setNotice("Draft header saved. No order lines or supplier dispatch have been created.");
      }
    } catch {
      if (mounted.current) {
        setNotice("Draft save unconfirmed. Retry the same draft rather than creating another.");
      }
    } finally {
      if (mounted.current) {
        await load();
        setBusy(false);
      }
      lock.current = false;
    }
  };

  const markSent = async (order: PurchaseOrder) => {
    if (!canApprove || !ready || lock.current || order.status !== "draft" || review) return;
    if (
      !window.confirm(
        "Confirm this order has already been approved and sent to the supplier outside Haccora.",
      )
    ) {
      return;
    }
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const result = await supabase
        .from("purchase_orders")
        .update({ status: "sent" })
        .eq("id", order.id)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("status", "draft")
        .eq("updated_at", order.updated_at)
        .select(fields)
        .maybeSingle();
      if (
        result.error ||
        !confirmsPurchaseWrite(result.data, {
          id: order.id,
          organization_id: organizationId,
          location_id: locationId,
          status: "sent",
        })
      ) {
        throw new Error("Dispatch record unconfirmed");
      }
      verifyPurchaseOrder(result.data, scope);
      if (mounted.current)
        setNotice("Recorded as sent externally. Haccora did not send a message.");
    } catch {
      if (mounted.current) setNotice("Dispatch update unconfirmed. Review the refreshed order.");
    } finally {
      if (mounted.current) {
        await load();
        setBusy(false);
      }
      lock.current = false;
    }
  };

  const today = operationalDate(new Date(), "Europe/London");
  const open = rows.filter((row) => ["draft", "sent", "partial"].includes(row.status));
  const due = open.filter((row) => row.expected_date === today).length;
  const overdue = open.filter((row) => row.expected_date && row.expected_date < today).length;

  return (
    <div className="space-y-6 p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">Procurement · selected kitchen</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Purchasing & receiving</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review orders, documented lines and linked goods-in evidence.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={loading || busy}
            onClick={() => void load()}
          >
            Refresh
          </button>
          {canDraft && (
            <button
              className="btn-alert-solid min-h-11 text-sm"
              disabled={!ready || busy || showForm || !!review}
              onClick={() => setShowForm(true)}
            >
              <PlusCircle size={16} className="mr-1.5 inline" /> Header only
            </button>
          )}
        </div>
      </div>
      {canDraft && (
        <ItemisedDraft
          org={organizationId}
          site={locationId}
          actor={userId}
          onSaved={() => void load()}
        />
      )}
      <GovernedReviewCard entry="purchasing" />
      {canReviewReceipts && (
        <Link to="/app/goodsin" className="text-sm font-semibold underline underline-offset-4">
          Goods-in register
        </Link>
      )}
      <p className="text-xs text-muted-foreground">
        Header values are recorded order amounts, not verified spend. Receipt associations do not
        establish full order fulfilment. Historical statuses remain as recorded.
      </p>
      {notice && (
        <p role="status" className="surface p-3 text-sm">
          {notice}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Matching visible orders", total],
          ["Open on this page", open.length],
          ["Due today on this page", due],
          ["Overdue on this page", overdue],
        ].map(([label, value]) => (
          <div className="surface p-5" key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-2 font-display text-3xl">{ready ? value : "—"}</p>
          </div>
        ))}
      </div>
      {showForm && canDraft && (
        <section className="surface space-y-3 p-5" aria-label="New purchase order draft">
          <h2 className="font-display text-xl">Create draft header</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="grid gap-1 text-sm">
              Supplier
              <input
                className="min-h-11 rounded-lg border border-border bg-card px-3"
                value={form.supplier}
                maxLength={160}
                disabled={busy || !!pending}
                onChange={(event) => setForm({ ...form, supplier: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Recorded total (£)
              <input
                className="min-h-11 rounded-lg border border-border bg-card px-3"
                inputMode="decimal"
                value={form.total}
                disabled={busy || !!pending}
                onChange={(event) => setForm({ ...form, total: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Expected delivery date
              <input
                className="min-h-11 rounded-lg border border-border bg-card px-3"
                type="date"
                value={form.eta}
                disabled={busy || !!pending}
                onChange={(event) => setForm({ ...form, eta: event.target.value })}
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Header only. No itemised quantities are created and no purchase order is sent.
          </p>
          <div className="flex gap-2">
            <button
              className="btn-alert-solid min-h-11 px-4 text-sm"
              disabled={!ready || !validForm || busy}
              onClick={() => void save()}
            >
              {busy ? "Saving…" : pending ? "Retry same draft" : "Save draft"}
            </button>
            <button
              className="btn-secondary min-h-11 px-4 text-sm"
              disabled={busy}
              onClick={() => {
                if (
                  pending &&
                  !window.confirm(
                    "Review the register for the previous draft before creating another.",
                  )
                )
                  return;
                setPending(null);
                setShowForm(false);
                setForm(emptyForm);
              }}
            >
              Close
            </button>
          </div>
        </section>
      )}
      {review && (
        <PurchaseOrderReview
          key={`${organizationId}:${locationId}:${review.id}:${review.updated_at}`}
          order={review}
          canLink={canLink}
          canReviewReceipts={canReviewReceipts}
          onClose={() => setReview(null)}
        />
      )}
      <label className="grid max-w-xs gap-1 text-sm">
        Order status
        <select
          value={filter}
          disabled={busy}
          className="min-h-11 rounded-lg border border-border bg-card px-3"
          onChange={(event) => {
            setFilter(event.target.value as "all" | POStatus);
            setPage(0);
          }}
        >
          <option value="all">All orders</option>
          {PO_STATUSES.map((status) => (
            <option key={status} value={status}>
              {labels[status]}
            </option>
          ))}
        </select>
      </label>
      <div className="surface overflow-hidden">
        {loading ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="mr-2 inline animate-spin" /> Checking orders…
          </p>
        ) : !ready ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {error}
          </p>
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No visible matching purchase orders in this kitchen.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((order) => (
              <li className="grid gap-3 px-5 py-4 md:grid-cols-12 md:items-center" key={order.id}>
                <div className="min-w-0 md:col-span-4">
                  <p className="font-semibold">
                    <ShoppingCart size={14} className="mr-1 inline" />
                    {order.supplier}
                  </p>
                  <p className="break-all text-xs text-muted-foreground">{order.po_number}</p>
                </div>
                <div className="text-sm md:col-span-2">
                  <p className="text-xs text-muted-foreground">Expected date</p>
                  {order.expected_date || "Not set"}
                </div>
                <div className="text-sm md:col-span-2">
                  <p className="text-xs text-muted-foreground">Header amount</p>
                  {money(order.total_eur)}
                </div>
                <div className="text-sm md:col-span-2">
                  <p className="font-medium">{labels[order.status]}</p>
                  <p className="text-xs text-muted-foreground">{order.line_count} declared lines</p>
                </div>
                <div className="flex flex-wrap gap-2 md:col-span-2 md:justify-end">
                  <button
                    className="btn-secondary min-h-11 px-3 text-sm"
                    disabled={busy || showForm || !!review}
                    onClick={() => setReview(order)}
                  >
                    Review
                  </button>
                  {canApprove && order.status === "draft" && (
                    <button
                      className="btn-secondary min-h-11 px-3 text-sm"
                      disabled={busy || showForm || !!review}
                      onClick={() => void markSent(order)}
                    >
                      Record sent
                    </button>
                  )}
                </div>
                {canApprove && ["draft", "sent"].includes(order.status) && (
                  <SupplierWhatsApp
                    org={organizationId}
                    site={locationId}
                    actor={userId}
                    order={order.id}
                  />
                )}
                {canApprove && ["sent", "partial", "received"].includes(order.status) && (
                  <BuyerUpdates actor={userId} order={order.id} />
                )}
                {canApprove && ["sent", "partial", "received"].includes(order.status) && (
                  <SupplierRecord
                    org={organizationId}
                    site={locationId}
                    actor={userId}
                    order={order.id}
                    gbp={order.total_eur}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {ready && total > PO_PAGE_SIZE && (
        <nav
          className="flex flex-wrap items-center justify-between gap-2 text-sm"
          aria-label="Purchase order pages"
        >
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={page === 0 || busy}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous
          </button>
          <span>
            Page {page + 1} of {Math.ceil(total / PO_PAGE_SIZE)}
          </span>
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={offset + PO_PAGE_SIZE >= total || busy}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </nav>
      )}
      <BusinessServicePrompt
        services={["suppliers", "taxnuvia", "dishbee"]}
        title="Get more from your purchasing"
      />
    </div>
  );
}
