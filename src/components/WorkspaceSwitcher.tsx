import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  confirmedWorkspace,
  decodeWorkspaceChoices,
  sameWorkspace,
  type WorkspaceChoice,
} from "../../mobile/lib/workspace-selection";

export function WorkspaceSwitcher() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<WorkspaceChoice[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadRequired, setReloadRequired] = useState(false);
  const lock = useRef(false);
  const request = useRef(0);
  useEffect(() => {
    return () => {
      request.current += 1;
    };
  }, []);
  if (!user || user.platformRole || user.serviceStatus !== "active" || user.role === "inspector") {
    return null;
  }
  const actorId = user.id;
  const checkActor = async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error || data.session?.user.id !== actorId) throw new Error("Active account changed");
  };

  const load = async () => {
    if (lock.current || reloadRequired) return;
    const current = ++request.current;
    setChoices(null);
    setError("");
    try {
      await checkActor();
      const { data, error } = await (supabase as any).rpc("get_my_workspace_choices");
      await checkActor();
      if (current !== request.current) return;
      if (error) throw new Error("Workspaces unavailable");
      setChoices(decodeWorkspaceChoices(data));
    } catch {
      if (current === request.current) setError("Workspace choices unavailable. Retry loading.");
    }
  };
  const choose = async (choice: WorkspaceChoice) => {
    if (lock.current || reloadRequired || !choices?.some((item) => sameWorkspace(item, choice))) {
      return;
    }
    lock.current = true;
    const current = ++request.current;
    setBusy(true);
    setError("");
    let selectionAttempted = false;
    try {
      await checkActor();
      const available = await (supabase as any).rpc("get_my_workspace_choices");
      if (available.error) throw new Error("Workspaces unavailable");
      const target = decodeWorkspaceChoices(available.data).find((item) =>
        sameWorkspace(item, choice),
      );
      if (!target || target.role !== choice.role) throw new Error("Workspace access changed");
      await checkActor();
      if (current !== request.current) return;
      selectionAttempted = true;
      const { data, error } = await (supabase as any).rpc("select_my_workspace", {
        p_organization: target.organization_id,
        p_location: target.location_id,
      });
      if (error || !sameWorkspace(data, target)) throw new Error("Workspace switch not confirmed");
      await checkActor();
      const context = await supabase.rpc("get_my_context");
      await checkActor();
      if (context.error || !confirmedWorkspace(context.data, target)) {
        throw new Error("Live workspace confirmation required");
      }
      // A full remount prevents the previous company's cached route state flashing.
      window.location.assign("/app");
    } catch {
      setChoices(null);
      if (selectionAttempted) {
        // A lost acknowledgement can mean the server has switched even though this tab
        // still displays the old tenant. Require a fresh boot before any more recording.
        setReloadRequired(true);
        setError("Workspace switch could not be confirmed. Reload before recording evidence.");
      } else {
        setError("Workspace access could not be verified. Reload choices before selecting.");
      }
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
          if (!busy && !reloadRequired) {
            setOpen(next);
            if (!next) request.current += 1;
          }
        }}
      >
        <DialogContent
          className={
            busy || reloadRequired
              ? "max-h-[85vh] overflow-y-auto [&>button]:hidden"
              : "max-h-[85vh] overflow-y-auto"
          }
          onEscapeKeyDown={(event) => {
            if (busy || reloadRequired) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (busy || reloadRequired) event.preventDefault();
          }}
        >
          <DialogTitle>Choose company and kitchen</DialogTitle>
          <DialogDescription>
            Only companies where you have an active membership are available. Access remains subject
            to that company's role and permissions.
          </DialogDescription>
          {error && (
            <div role="alert" className="space-y-2 text-sm">
              <p>{error}</p>
              {reloadRequired ? (
                <button
                  type="button"
                  className="btn-secondary min-h-11"
                  onClick={() => window.location.assign("/app")}
                >
                  Reload workspace
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-secondary min-h-11"
                  onClick={() => void load()}
                >
                  Retry
                </button>
              )}
            </div>
          )}
          {busy && <p role="status">Confirming workspace selection…</p>}
          {choices === null && !error && !busy && <p role="status">Loading workspaces…</p>}
          {choices?.length === 0 && <p className="text-sm">No active workspaces available.</p>}
          <div className="space-y-2">
            {choices?.map((choice) => {
              const active =
                user.organizationId === choice.organization_id &&
                user.locationId === choice.location_id;
              return (
                <button
                  type="button"
                  key={choice.organization_id + ":" + choice.location_id}
                  disabled={busy || reloadRequired || active}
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
