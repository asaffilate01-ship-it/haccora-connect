import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
type Row = {
  id: string;
  event_key: string;
  event_type: string;
  status: string;
  target_table: string | null;
  target_id: string | null;
  received_at: string;
};
export function DishbeeReceiptReview({
  org,
  site,
  connection,
}: {
  org: string;
  site: string;
  connection: string;
}) {
  const [revision, setRevision] = useState(0);
  const [exceptions, setExceptions] = useState(true);
  const [report, setReport] = useState<{ items: Row[]; count: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    async function read() {
      try {
        let q = supabase
          .from("dishbee_runtime_events")
          .select("id,event_key,event_type,status,target_table,target_id,received_at", {
            count: "exact",
          })
          .eq("organization_id", org)
          .eq("connection_id", connection)
          .eq("haccora_location_id", site);
        if (exceptions) q = q.or("status.neq.processed,target_id.is.null,target_table.is.null");
        const r = await q.order("received_at", { ascending: false }).order("id").limit(25);
        if (r.error || r.count === null || !r.data || r.data.length !== Math.min(r.count, 25))
          throw Error();
        if (current) setReport({ count: r.count, items: r.data });
      } catch {
        if (current) setFailed(true);
      }
    }
    void read();
    return () => {
      current = false;
    };
  }, [org, site, connection, revision, exceptions]);
  return (
    <section className="surface space-y-3 p-5">
      <h2 className="font-display text-xl">Dishbee receipt review</h2>
      <p className="text-sm">
        Current premises only. Match the event key and target with Dishbee before retrying a
        delivery. Order handovers are reviewed in Traceability.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className="btn-secondary min-h-12"
          onClick={() => {
            setReport(null);
            setFailed(false);
            setExceptions(!exceptions);
          }}
        >
          {exceptions ? "Show all receipts" : "Show exceptions"}
        </button>
        <button
          className="btn-secondary min-h-12"
          onClick={() => {
            setReport(null);
            setFailed(false);
            setRevision((v) => v + 1);
          }}
        >
          Refresh receipts
        </button>
      </div>
      <p role="status">
        {failed
          ? "Receipts unavailable. Refresh before taking action."
          : report
            ? "Showing " +
              report.items.length +
              " of " +
              report.count +
              (exceptions ? " exceptions" : " receipts")
            : "Checking receipts…"}
      </p>
      {report?.items.map((r) => (
        <article className="rounded-xl border p-3 text-sm break-all" key={r.id}>
          <strong>{r.event_type}</strong>
          <p>{r.event_key}</p>
          <p>
            {r.status === "processed" && r.target_id && r.target_table
              ? r.target_table + " · " + r.target_id
              : r.status + " · Review required"}
          </p>
          <time>{r.received_at}</time>
        </article>
      ))}
    </section>
  );
}
