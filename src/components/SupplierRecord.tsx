import { useRef, useState } from "react";
import { documentKinds, documentValue, verifyStatement, pounds } from "@/lib/supplier-record";
import { supabase } from "@/integrations/supabase/haccora-client";

export function SupplierRecord({
  org,
  site,
  actor,
  order,
  gbp,
}: {
  org: string;
  site: string;
  actor: string;
  order: string;
  gbp: number;
}) {
  const [result, setResult] = useState<ReturnType<typeof verifyStatement> | null>(null);
  const [kind, setKind] = useState("acknowledgement");
  const [reference, setRef] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const money = kind === "invoice" || kind === "credit";
  const pence = documentValue(kind, reference, amount);
  async function load(save = false) {
    if (lock.current || (save && pence === null)) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    setResult(null);
    try {
      const { data, error } = await supabase.rpc("supplier_evidence", {
        p_org: org,
        p_site: site,
        p_actor: actor,
        p_order: order,
        ...(save ? { p_kind: kind, p_reference: reference, p_pence: pence ?? 0 } : {}),
      });
      if (error) throw error;
      const statement = verifyStatement(data, org, site, actor, order, gbp);
      if (
        save &&
        !statement.documents.some(
          (d) =>
            d.kind === kind &&
            d.reference.toLowerCase() === reference.toLowerCase() &&
            d.pence === pence,
        )
      )
        throw Error();
      setResult(statement);
      if (save) {
        setRef("");
        setAmount("");
        setMessage("Reference recorded. No payment or stock change.");
      }
    } catch {
      setMessage(
        save
          ? "Save unconfirmed. Reload and check the reference, amount and credit balance."
          : "No verified statement available. Check permissions, setup and the supplier link.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <details className="md:col-span-12 border-t pt-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        Supplier responses, invoices and credits
      </summary>
      <div className="my-2 grid gap-3">
        <button className="btn-secondary min-h-12" disabled={busy} onClick={() => void load()}>
          {busy ? "Checking…" : "Load supplier records"}
        </button>
        <p role="status">{message}</p>
        {result && (
          <>
            <p>
              Invoices {pounds(result.invoices)} · Credits {pounds(result.credits)} ·{" "}
              {result.variance === null
                ? "Awaiting invoice"
                : result.variance === 0
                  ? "Net invoice total matches order header"
                  : "Net less order header " + pounds(result.variance)}
            </p>
            <ul>
              {result.documents.map((d) => (
                <li key={d.kind + d.reference} className="break-all">
                  {d.kind} · {d.reference} {d.pence ? pounds(d.pence) : ""} ·{" "}
                  {new Date(d.at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                </li>
              ))}
            </ul>
            <p>
              Record a document received outside Haccora. Check the supplier, lines and receipts
              first. A substitution still needs ingredient and allergen review. References cannot be
              edited here.
            </p>
            <label>
              Document type
              <select
                className="fld"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setAmount("");
                  setRef("");
                }}
              >
                {documentKinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Supplier reference (letters, numbers, dot, slash, underscore or hyphen)
              <input
                className="fld"
                value={reference}
                maxLength={100}
                onChange={(e) => setRef(e.target.value)}
              />
            </label>
            {money && (
              <label>
                Amount including VAT (£)
                <input
                  className="fld"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
            )}
            <button
              className="btn-red min-h-12"
              disabled={busy || pence === null}
              onClick={() => {
                if (window.confirm("Record this supplier document against the selected order?"))
                  void load(true);
              }}
            >
              Record document
            </button>
          </>
        )}
      </div>
    </details>
  );
}
