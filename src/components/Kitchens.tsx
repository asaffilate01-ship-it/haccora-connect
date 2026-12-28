import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { comparison, kitchenText } from "@/lib/kitchens";

export function Kitchens({ org, actor }: { org: string; actor: string }) {
  const [report, setReport] = useState<ReturnType<typeof comparison> | null>(null);
  const [message, setMessage] = useState("");
  const version = useRef(0);
  useEffect(
    () => () => {
      version.current++;
    },
    [org, actor],
  );
  async function refresh() {
    const token = ++version.current;
    setReport(null);
    setMessage("Comparing kitchens…");
    try {
      const { data, error } = await supabase.rpc("owner_kitchens", { p_org: org, p_actor: actor });
      if (token !== version.current) return;
      if (error) throw error;
      const result = comparison(data, org, actor);
      setReport(result);
      setMessage(result.sites.length ? "" : "No visible active kitchens.");
    } catch {
      if (token === version.current)
        setMessage("Comparison unavailable. Confirm owner access and database setup.");
    }
  }
  return (
    <section className="surface my-4 p-4">
      <button type="button" className="btn-secondary min-h-12" onClick={refresh}>
        {report ? "Refresh kitchen comparison" : "Compare kitchens"}
      </button>
      <p role="status" className="mt-2 text-sm">
        {message}
      </p>
      {report && (
        <>
          <p className="text-sm">
            Visible records at{" "}
            {new Date(report.asOf).toLocaleString("en-GB", { timeZone: "Europe/London" })} UK time.
            Checks are for today. Orders and incidents include earlier open records.
          </p>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {report.sites.map((s) => (
              <li key={s.id} className="rounded-xl border p-4 break-words">
                <strong>{s.name}</strong>
                <p className="mt-1 text-sm">{kitchenText(s)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
