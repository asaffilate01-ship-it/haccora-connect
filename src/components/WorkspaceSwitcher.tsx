import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";

type Choice = {
  organization_id: string;
  organization_name: string;
  location_id: string;
  location_name: string;
  role: string;
};

export function WorkspaceSwitcher() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const request = useRef(0);
  if (!user || user.role === "inspector") return null;

  const load = async () => {
    const current = ++request.current;
    setChoices(null);
    setError("");
    try {
      const { data, error } = await (supabase as any).rpc("get_my_workspace_choices");
      if (current !== request.current) return;
      if (error || !Array.isArray(data)) throw new Error("Workspaces unavailable");
      setChoices(data as Choice[]);
    } catch {
      if (current === request.current) setError("Workspace choices unavailable. Retry loading.");
    }
  };
  const choose = async (choice: Choice) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await (supabase as any).rpc("select_my_workspace", {
        p_organization: choice.organization_id,
        p_location: choice.location_id,
      });
      if (
        error ||
        data?.organization_id !== choice.organization_id ||
        data?.location_id !== choice.location_id
      ) {
        throw new Error("Workspace switch not confirmed");
      }
      // A full remount prevents the previous company's cached route state flashing.
      window.location.assign("/app");
    } catch {
      setError("Workspace switch could not be confirmed. Reload before recording evidence.");
      setBusy(false);
      lock.current = false;
    }
  };
  return (
    <>
      <button
        type="button"
        className="rounded-full border border-white/30 px-2 py-1 text-[11px] font-semibold"
        onClick={() => {
          setOpen(true);
          void load();
        }}
      >
        Switch workspace
      </button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) {
            setOpen(next);
            if (!next) request.current += 1;
          }
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogTitle>Choose company and kitchen</DialogTitle>
          <DialogDescription>
            Only companies where you have an active membership are available. Access remains subject
            to that company's role and permissions.
          </DialogDescription>
          {error && (
            <div role="alert" className="space-y-2 text-sm">
              <p>{error}</p>
              <button type="button" className="btn-secondary min-h-11" onClick={() => void load()}>
                Retry
              </button>
            </div>
          )}
          {choices === null && !error && <p role="status">Loading workspaces…</p>}
          {choices?.length === 0 && <p className="text-sm">No active workspaces available.</p>}
          <div className="space-y-2">
            {choices?.map((choice) => {
              const active =
                user.organizationId === choice.organization_id &&
                user.locationId === choice.location_id;
              return (
                <button
                  type="button"
                  key={choice.location_id}
                  disabled={busy || active}
                  onClick={() => void choose(choice)}
                  className="block min-h-12 w-full rounded-xl border border-border p-3 text-left text-sm disabled:opacity-60"
                >
                  <strong className="block">{choice.organization_name}</strong>
                  {choice.location_name} · {choice.role}
                  {active ? " · Current" : ""}
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
