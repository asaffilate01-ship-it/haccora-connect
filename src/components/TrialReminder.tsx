import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
// In-memory only. No ad provider receives browsing history or form data.
export function TrialReminder() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [state, setState] = useState<"idle" | "visited" | "hidden">("idle");
  useEffect(() => {
    if (path === "/home" || path === "/pricing")
      setState((old) => (old === "idle" ? "visited" : old));
    if (path === "/contact" || path === "/login" || path.startsWith("/app")) setState("hidden");
  }, [path]);
  if (state !== "visited" || !["/features", "/blog", "/blog/", "/"].includes(path)) return null;
  return (
    <aside
      aria-label="Trial information"
      className="flex flex-wrap items-center justify-center gap-3 bg-neutral-950 px-4 py-2 text-sm text-white print:hidden"
    >
      <span>Essentials from £9.99/month + VAT</span>
      <Link
        className="inline-flex min-h-11 items-center font-bold underline"
        to="/contact"
        search={{ interest: "trial" }}
      >
        Request a two-month trial
      </Link>
      <button className="min-h-11 px-3" onClick={() => setState("hidden")}>
        Dismiss
      </button>
    </aside>
  );
}
