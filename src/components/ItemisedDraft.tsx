import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { prepareOrder, emptyEntry, purchaseArgs, confirmedOrder } from "@/lib/order-builder";
export function ItemisedDraft({
  org,
  site,
  actor,
  onSaved,
}: {
  org: string;
  site: string;
  actor: string;
  onSaved: () => void;
}) {
  const [rows, setRows] = useState([emptyEntry()]);
  const [supplier, setSupplier] = useState("");
  const [vendors, setVendors] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("Checking ordering access…");
  const [request, setRequest] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let current = true;
    async function check() {
      try {
        const { data, error } = await supabase.rpc("can_create_itemised_purchase", {
          p_org: org,
          p_site: site,
          p_actor: actor,
        });
        if (error || data !== true) throw Error();
        const list = await supabase
          .from("suppliers")
          .select("name")
          .eq("organization_id", org)
          .eq("location_id", site)
          .eq("status", "approved")
          .order("name")
          .limit(100);
        if (list.error) throw Error();
        if (current) {
          setVendors((list.data ?? []).map((r: { name: string }) => r.name));
          setReady(true);
          setMsg(
            "Use an approved supplier for this kitchen. Confirm pack sizes, quantities and prices before saving.",
          );
        }
      } catch {
        if (current) setMsg("Itemised ordering unavailable. Check permissions and database setup.");
      }
    }
    void check();
    return () => {
      current = false;
    };
  }, [org, site, actor]);
  const order = prepareOrder(supplier, rows);
  async function save() {
    if (lock.current || !order || !ready) return;
    lock.current = true;
    setBusy(true);
    const key = request || crypto.randomUUID();
    setRequest(key);
    try {
      const args = purchaseArgs(org, site, actor, key, order);
      const { data, error } = await supabase.rpc("create_itemised_purchase", args);
      if (!request && (error?.code === "P0002" || error?.code === "P0003")) {
        setRequest("");
        setMsg(
          "Draft rejected. Select a single approved supplier at this kitchen and check certificate dates.",
        );
        return;
      }
      if (error || !confirmedOrder(data, args, order.total)) throw Error();
      setMsg("Saved PO-" + key + ". No supplier message sent.");
      setSupplier("");
      setRows([emptyEntry()]);
      setRequest("");
      onSaved();
    } catch {
      setMsg(
        "Save unconfirmed. Check PO-" +
          key +
          " before retrying. Check supplier approval and certificate dates.",
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <details className="surface p-5">
      <summary className="cursor-pointer font-semibold">Create an itemised purchase order</summary>
      <p role="status" className="my-3 text-sm">
        {msg}
      </p>
      {ready && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={!!request} className="space-y-4">
            <label className="block">
              Supplier
              <input
                className="fld w-full"
                list="approved-vendors"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                required
                maxLength={160}
              />
            </label>
            <datalist id="approved-vendors">
              {vendors.map((v, i) => (
                <option key={i} value={v} />
              ))}
            </datalist>
            {rows.map((row, i) => (
              <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" key={i}>
                <legend>Item {i + 1}</legend>
                {(["description", "quantity", "unit", "price"] as const).map((k) => (
                  <label key={k} className="text-sm">
                    {
                      {
                        description: "Product",
                        quantity: "Quantity",
                        unit: "Unit",
                        price: "Unit price (£)",
                      }[k]
                    }
                    <input
                      className="fld w-full"
                      value={row[k]}
                      inputMode={k === "price" || k === "quantity" ? "decimal" : "text"}
                      required
                      onChange={(e) =>
                        setRows(rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)))
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  className="min-h-12"
                  disabled={rows.length === 1}
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  Remove item {i + 1}
                </button>
              </fieldset>
            ))}
            <button
              type="button"
              disabled={rows.length >= 50}
              className="btn-secondary min-h-12"
              onClick={() => setRows([...rows, emptyEntry()])}
            >
              Add product
            </button>
          </fieldset>
          <p aria-live="polite" className="my-4 font-semibold">
            {order
              ? "Draft total £" + (order.total / 100).toFixed(2)
              : "Enter positive quantities (up to three decimals) and GBP prices."}
          </p>
          <button disabled={!order || busy} className="btn-red min-h-12">
            {busy ? "Saving…" : request ? "Retry same draft" : "Save itemised draft"}
          </button>
        </form>
      )}
    </details>
  );
}
