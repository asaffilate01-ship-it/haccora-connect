import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  unpack,
  actions,
  choices,
  labels,
  type VendorOrder,
  type OrderUpdate,
} from "@/lib/vendor-orders";

export async function loadVendor(
  actor: string,
  order?: string,
  event?: OrderUpdate,
  note = "",
  buyer = false,
) {
  const { data, error } = await (supabase as any).rpc("vendor_orders", {
    p_actor: actor,
    p_order: order ?? null,
    p_event: event ?? null,
    p_detail: note.trim(),
    p_buyer: buyer,
  });
  if (error) throw Error("Could not verify orders");
  return unpack(data);
}
export function VendorOrders({ actor, buyerOrder }: { actor: string; buyerOrder?: string }) {
  const [orders, set] = useState<VendorOrder[] | null>(null);
  const [failed, fail] = useState(false);
  const [revision, reload] = useState(0);
  const [busy, wait] = useState(false);
  const [notes, edit] = useState<Record<string, string>>({});
  const [problem, report] = useState("");
  useEffect(() => {
    let version = 0;
    function refresh() {
      const id = ++version;
      set(null);
      fail(false);
      if (document.hidden) return;
      void loadVendor(actor, buyerOrder, undefined, "", !!buyerOrder)
        .then((rows) => {
          if (id === version) set(rows);
        })
        .catch(() => {
          if (id === version) fail(true);
        });
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      version++;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [actor, buyerOrder, revision]);
  async function save(order: VendorOrder, event: OrderUpdate) {
    if (busy || buyerOrder || !choices(order).includes(event)) return;
    const note = notes[order.id] ?? "";
    if (!window.confirm(actions[event] + " · " + order.number + "?")) return;
    wait(true);
    report("");
    try {
      await loadVendor(actor, order.id, event, note);
      edit((old) => ({ ...old, [order.id]: "" }));
    } catch {
      report("Update not confirmed. Check the latest order before retrying.");
    } finally {
      wait(false);
      reload((x) => x + 1);
    }
  }
  return (
    <div className="space-y-4">
      {problem && <p role="alert">{problem}</p>}
      {failed ? (
        <p role="alert">Supplier updates unavailable. Check your access and retry.</p>
      ) : !orders ? (
        <p role="status">Checking assigned orders…</p>
      ) : !orders.length ? (
        <p>No released orders available.</p>
      ) : (
        orders.map((o) => (
          <article key={o.id} className="rounded-2xl border bg-white p-4 text-black space-y-3">
            {!buyerOrder && (
              <>
                <h2 className="font-bold">
                  {o.customer} · {o.site}
                </h2>
                <p className="break-all">
                  {o.supplier} · {o.number}
                </p>
                <p>
                  £{o.total.toFixed(2)} · {o.state} · {o.due ?? "Date to agree"}
                </p>
                <ul>
                  {o.lines.map((l, i) => (
                    <li key={i}>
                      {l.qty} {l.unit} · {l.name}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!o.updates.length && <p>Awaiting supplier response</p>}
            {o.updates.map((u) => (
              <p key={u.event} className="break-words">
                <strong>{labels[u.event]}</strong> · {new Date(u.at).toLocaleString("en-GB")}{" "}
                {u.detail}
              </p>
            ))}
            {!buyerOrder && choices(o).length > 0 && (
              <>
                <label className="block">
                  Delivery note or issue
                  <input
                    className="mt-1 block w-full rounded-xl border p-3"
                    maxLength={360}
                    value={notes[o.id] ?? ""}
                    onChange={(e) => edit({ ...notes, [o.id]: e.target.value })}
                  />
                </label>
                <div className="flex flex-wrap gap-3">
                  {choices(o).map((event) => (
                    <button
                      disabled={busy || (event === "issue" && !notes[o.id]?.trim())}
                      className="rounded-xl bg-black text-white px-4 min-h-12 disabled:opacity-50"
                      key={event}
                      onClick={() => void save(o, event)}
                    >
                      {actions[event]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </article>
        ))
      )}
      <button
        className="min-h-11 font-bold underline"
        disabled={busy}
        onClick={() => reload((x) => x + 1)}
      >
        Refresh updates
      </button>
    </div>
  );
}
export function BuyerUpdates({ actor, order }: { actor: string; order: string }) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)} className="md:col-span-12">
      <summary className="cursor-pointer font-bold py-3">Supplier delivery updates</summary>
      {open && <VendorOrders key={actor + order} actor={actor} buyerOrder={order} />}
    </details>
  );
}
