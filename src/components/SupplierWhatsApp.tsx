import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
type Ticket = {
  org: string;
  site: string;
  actor: string;
  order: string;
  notice: string | null;
  preview: string | null;
  code: string | null;
  expires: string | null;
  suffix: string | null;
  status: string;
};
export function SupplierWhatsApp({
  org,
  site,
  actor,
  order,
}: {
  org: string;
  site: string;
  actor: string;
  order: string;
}) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const sender = import.meta.env.VITE_HACCORA_WA_SENDER ?? "";
  if (import.meta.env.VITE_HACCORA_WA_ORG !== org || !/^\+447[1-57-9]\d{8}$/.test(sender))
    return null;
  async function act(action: "view" | "release" | "revoke") {
    if (lock.current) return;
    if (
      action === "release" &&
      !window.confirm(
        "I checked the order, supplier’s WhatsApp number and permission to share these details. Release this order and allow an alert for an opted-in supplier?",
      )
    )
      return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase.rpc("wa_release", {
        p_org: org,
        p_site: site,
        p_actor: actor,
        p_order: order,
        p_action: action,
        ...(action === "release" ? { p_phone: phone, p_preview: ticket?.preview ?? "" } : {}),
      });
      const t = data as unknown as Ticket;
      if (
        error ||
        !t ||
        t.actor !== actor ||
        t.order !== order ||
        t.org !== org ||
        t.site !== site ||
        ![
          "released",
          "requested",
          "expired",
          "revoked",
          "acknowledged",
          "declined",
          "draft",
        ].includes(t.status)
      )
        throw Error();
      setTicket(t);
      setPhone("");
    } catch {
      setTicket(null);
      setMessage(
        "Update unconfirmed. Reload and check the order, selected kitchen, supplier approval and certificate date.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <details className="border-t pt-3 md:col-span-12 text-sm">
      <summary className="cursor-pointer font-semibold">Supplier WhatsApp</summary>
      <div className="grid gap-3 mt-3">
        <button className="btn-secondary min-h-12" disabled={busy} onClick={() => void act("view")}>
          {busy ? "Checking…" : "Check release status"}
        </button>
        <p role="status">{message}</p>
        {ticket && (
          <>
            <strong>
              {ticket.status} {ticket.suffix ? "· number ending " + ticket.suffix : ""}
            </strong>
            {ticket.notice && (
              <p>
                Order alert ·{" "}
                {ticket.notice === "accepted"
                  ? "Accepted by Twilio, delivery unconfirmed"
                  : ticket.notice === "claimed"
                    ? "Processing, check before resending"
                    : "Check delivery manually"}
              </p>
            )}
            {ticket.preview && (
              <pre className="whitespace-pre-wrap break-words rounded-xl bg-muted p-3">
                {ticket.preview}
              </pre>
            )}
            {ticket.code && ticket.expires && (
              <>
                <p>
                  Give the verified supplier this private instruction through an agreed channel. The
                  order is returned automatically when they request it from their registered number.
                  Expires{" "}
                  {new Date(ticket.expires).toLocaleString("en-GB", { timeZone: "Europe/London" })}{" "}
                  UK time.
                </p>
                <p className="select-all break-all">
                  WhatsApp {sender} with ORDER {ticket.code}
                </p>
              </>
            )}
            {["released", "requested", "expired"].includes(ticket.status) && (
              <button
                className="btn-secondary min-h-12"
                disabled={busy}
                onClick={() => void act("revoke")}
              >
                Revoke access
              </button>
            )}
            {["draft", "revoked"].includes(ticket.status) &&
              (ticket.preview && ticket.preview.length <= 1150 ? (
                <>
                  <label>
                    Verified UK supplier mobile (+447…)
                    <input
                      type="tel"
                      className="fld"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\s/g, ""))}
                    />
                  </label>
                  <button
                    className="btn-red min-h-12"
                    disabled={busy || !/^\+447[1-57-9]\d{8}$/.test(phone) || sender === phone}
                    onClick={() => void act("release")}
                  >
                    Release for 24 hours
                  </button>
                </>
              ) : (
                <p>
                  Check the approved supplier link, certificate expiry and order length. Use manual
                  review if unavailable.
                </p>
              ))}
            <p>
              Only a supplier acknowledgement marks this order sent. Check before sending it
              separately.
            </p>
          </>
        )}
      </div>
    </details>
  );
}
