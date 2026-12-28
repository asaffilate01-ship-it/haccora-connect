import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";

export function TrialTipChoice({ org, actor }: { org: string; actor: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let current = true;
    async function read() {
      try {
        const { data, error } = await supabase.rpc("my_trial_tips", { p_org: org, p_actor: actor });
        if (error || typeof data !== "boolean") throw Error();
        if (current) setEnabled(data);
      } catch {
        if (current) setMessage("Email tip settings are unavailable.");
      }
    }
    void read();
    return () => {
      current = false;
    };
  }, [org, actor]);
  async function change() {
    if (enabled === null || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("my_trial_tips", {
        p_org: org,
        p_actor: actor,
        p_enable: !enabled,
      });
      if (error || data !== !enabled) throw Error();
      setEnabled(data);
      setMessage(
        data ? "Preference saved. Delivery depends on the email service." : "Email tips stopped.",
      );
    } catch {
      setMessage(
        "Change unconfirmed. Refresh and check trial dates and email preferences before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-5 border-t pt-4">
      <h3 className="font-semibold">Optional trial emails</h3>
      <p className="my-2 text-sm">
        Receive up to one setup tip each day during the first seven calendar days of your approved
        trial. Normal email notifications must be enabled. Stop here at any time.
      </p>
      {enabled !== null && (
        <button className="btn-secondary min-h-12" disabled={busy} onClick={change}>
          {busy ? "Saving…" : enabled ? "Stop email tips" : "Email me setup tips"}
        </button>
      )}
      <p role="status" className="mt-2 text-sm">
        {message}
      </p>
    </div>
  );
}
