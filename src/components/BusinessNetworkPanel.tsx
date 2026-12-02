import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";

type Mode = "independent" | "managed";
type Branch = {
  id: string;
  name: string;
  open_checks: number;
  temperature_exceptions: number;
  open_actions: number;
};
type Relationship = { id: string; name: string; mode: Mode };
type Franchise = Relationship & {
  service_status: string;
  active_premises: number | null;
  open_actions: number | null;
};
type Network = {
  organization_id: string;
  day: string;
  branches: Branch[];
  franchisees: Franchise[];
  headquarters: Relationship | null;
  invites: { id: string; mode: Mode; expires_at: string }[];
};

const rpc = (name: string, args?: Record<string, unknown>) => (supabase as any).rpc(name, args);
const modeName = (mode: Mode) => (mode === "managed" ? "Centrally managed" : "Self-managed");

export function BusinessNetworkPanel() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const [network, setNetwork] = useState<Network | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("independent");
  const [acceptMode, setAcceptMode] = useState<Mode>("independent");
  const [code, setCode] = useState("");
  const [invite, setInvite] = useState<string | null>(null);
  const lock = useRef(false);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setNetwork(null);
    setError("");
    try {
      const { data, error } = await rpc("get_my_business_network");
      if (request !== generation.current) return;
      if (
        error ||
        data?.organization_id !== organizationId ||
        !Array.isArray(data.branches) ||
        !Array.isArray(data.franchisees) ||
        !Array.isArray(data.invites)
      ) {
        throw new Error("Network unavailable");
      }
      setNetwork(data as Network);
    } catch {
      if (request === generation.current) setError("Network evidence could not be loaded.");
    }
  }, [organizationId]);
  useEffect(() => {
    if (user?.role === "owner" && organizationId) void load();
    return () => {
      generation.current += 1;
    };
  }, [load, organizationId, user?.role]);

  if (user?.role !== "owner" || !organizationId) return null;
  const act = async (
    name: string,
    args: Record<string, unknown>,
    message: string,
    created = false,
  ) => {
    if (lock.current || !network) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const { data, error } = await rpc(name, args);
      if (error || !data) throw new Error("Network change not confirmed");
      if (created) {
        if (typeof data.code !== "string") throw new Error("Invitation code unavailable");
        setInvite(data.code);
      }
      setCode("");
      setNotice(message);
      await load();
    } catch {
      setError("Change not confirmed. Check owner access and MFA, then refresh before retrying.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <section id="business-network" className="surface space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Head office</div>
          <h2 className="font-display text-xl">Branches, kitchens & franchise network</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            One company can operate multiple kitchens. Franchise companies keep separate records,
            owners, subscriptions and permissions.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          className="btn-secondary min-h-11"
          onClick={() => void load()}
        >
          Refresh network
        </button>
      </header>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {!network ? (
        !error && (
          <p role="status" className="text-sm">
            Loading network evidence…
          </p>
        )
      ) : (
        <>
          <div>
            <h3 className="font-semibold">Company-owned branches and kitchens</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Active premises · {network.day} (UK date). Open checks and temperature exceptions are
              today's records; open corrective actions include earlier dates.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {network.branches.map((branch) => (
                <article key={branch.id} className="rounded-xl border border-border p-4">
                  <h4 className="font-semibold break-words">{branch.name}</h4>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt>Open checks</dt>
                      <dd>{branch.open_checks}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Temperature exceptions</dt>
                      <dd>{branch.temperature_exceptions}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Open corrective actions</dt>
                      <dd>{branch.open_actions}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            {!network.branches.length && <p className="text-sm">No active premises.</p>}
            <p className="mt-2 text-xs text-muted-foreground">
              Add kitchens in Premises below. Use Switch workspace to enter a kitchen. Counts are
              recorded evidence, not a food hygiene rating. Records without a premises are excluded.
            </p>
          </div>
          <div className="border-t border-border pt-4">
            <h3 className="font-semibold">Franchise companies</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Owners approve a relationship using a one-time invitation. Head office receives only
              the agreed company-level summary. In managed mode, the franchisee owner separately
              invites named managers using Team members. A link never grants access by itself.
            </p>
            {network.headquarters && (
              <div className="mt-3 rounded-xl border border-border p-4 text-sm">
                <p>Head office: {network.headquarters.name}</p>
                <p>{modeName(network.headquarters.mode)}</p>
                <button
                  type="button"
                  disabled={busy}
                  className="btn-secondary mt-2 min-h-11"
                  onClick={() => {
                    if (
                      confirm(
                        "End summary sharing? Existing team memberships must be reviewed separately.",
                      )
                    ) {
                      void act(
                        "revoke_franchise_link",
                        { p_id: network.headquarters!.id },
                        "Franchise link revoked.",
                      );
                    }
                  }}
                >
                  End relationship
                </button>
              </div>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {network.franchisees.map((franchise) => (
                <article key={franchise.id} className="rounded-xl border border-border p-4 text-sm">
                  <h4 className="font-semibold break-words">{franchise.name}</h4>
                  <p className="mt-1 text-xs">{modeName(franchise.mode)}</p>
                  <p className="mt-2">
                    {franchise.service_status === "active"
                      ? `${franchise.active_premises} premises · ${franchise.open_actions} open actions`
                      : "Summary unavailable"}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    className="btn-secondary mt-3 min-h-11"
                    onClick={() => {
                      if (
                        confirm("End this relationship? Existing team memberships are separate.")
                      ) {
                        void act(
                          "revoke_franchise_link",
                          { p_id: franchise.id },
                          "Franchise link revoked.",
                        );
                      }
                    }}
                  >
                    End relationship
                  </button>
                </article>
              ))}
            </div>
            {!network.franchisees.length && !network.headquarters && (
              <p className="mt-3 text-sm text-muted-foreground">
                No approved franchise relationships.
              </p>
            )}
          </div>
          <div className="grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
            {!network.headquarters && (
              <div className="space-y-3">
                <h3 className="font-semibold">Invite a franchise company</h3>
                <label className="block text-sm">
                  Management model
                  <select
                    className="field mt-1"
                    value={mode}
                    onChange={(event) => setMode(event.target.value as Mode)}
                  >
                    <option value="independent">Self-managed franchisee</option>
                    <option value="managed">Centrally managed with named delegated managers</option>
                  </select>
                </label>
                <button
                  type="button"
                  disabled={busy || Boolean(invite)}
                  className="btn-primary min-h-11"
                  onClick={() =>
                    void act(
                      "create_franchise_invite",
                      { p_mode: mode },
                      "Invitation created.",
                      true,
                    )
                  }
                >
                  Generate one-time invitation
                </button>
                {invite && (
                  <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
                    <p>Share privately with the other company's owner. Expires in 24 hours.</p>
                    <code className="block break-all">{invite}</code>
                    <button
                      type="button"
                      className="btn-secondary min-h-11"
                      onClick={() => setInvite(null)}
                    >
                      I saved the code
                    </button>
                  </div>
                )}
                {network.invites.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span>{modeName(item.mode)} · pending</span>
                    <button
                      type="button"
                      disabled={busy}
                      className="btn-secondary min-h-11"
                      onClick={() =>
                        void act(
                          "cancel_franchise_invite",
                          { p_id: item.id },
                          "Invitation cancelled.",
                        )
                      }
                    >
                      Cancel invitation
                    </button>
                  </div>
                ))}
              </div>
            )}
            {!network.headquarters && !network.franchisees.length && (
              <div className="space-y-3">
                <h3 className="font-semibold">Join a franchise network</h3>
                <label className="block text-sm">
                  Invitation code
                  <input
                    className="field mt-1"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  Agreed management model
                  <select
                    className="field mt-1"
                    value={acceptMode}
                    onChange={(event) => setAcceptMode(event.target.value as Mode)}
                  >
                    <option value="independent">Self-managed</option>
                    <option value="managed">Centrally managed</option>
                  </select>
                </label>
                <p className="text-xs text-muted-foreground">
                  Accepting shares premises totals and open corrective-action counts with head
                  office. It does not share private records or grant operational permissions.
                </p>
                <button
                  type="button"
                  disabled={busy || !/^[0-9a-f-]{36}$/i.test(code.trim())}
                  className="btn-primary min-h-11"
                  onClick={() =>
                    void act(
                      "accept_franchise_invite",
                      { p_code: code.trim(), p_mode: acceptMode },
                      "Franchise relationship approved.",
                    )
                  }
                >
                  Accept and share summaries
                </button>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Network changes require owner MFA. Manage named delegated users in Team members, and
            suspend their memberships separately when delegation ends.{" "}
            <Link to="/app/security" className="underline">
              Security settings
            </Link>
          </p>
        </>
      )}
    </section>
  );
}
