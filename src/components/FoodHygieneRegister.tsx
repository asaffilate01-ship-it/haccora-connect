import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";

type Qualification = {
  id: string;
  level: number;
  title: string;
  provider: string;
  reference: string;
  completed_on: string;
  provider_expires_on: string | null;
  renewal_due_on: string;
  document_id: string;
};
type Member = {
  id: string;
  name: string;
  role: string;
  history_count: number;
  status: "missing" | "source_review" | "overdue" | "due_soon" | "current";
  qualification: Qualification | null;
};
type Register = {
  organization_id: string;
  day: string;
  can_verify: boolean;
  members: Member[];
  sources: { id: string; title: string; member_id: string }[];
};
const statusLabel: Record<Member["status"], string> = {
  missing: "Level 2+ evidence missing",
  source_review: "Source evidence needs review",
  overdue: "Renewal or provider expiry passed",
  due_soon: "Due today or within 30 days",
  current: "Recorded evidence current",
};
const emptyForm = {
  member: "",
  document: "",
  level: "2",
  title: "",
  provider: "",
  reference: "",
  completed: "",
  expiry: "",
  renewal: "",
};
const rpc = (name: string, args?: Record<string, unknown>) => (supabase as any).rpc(name, args);

export function FoodHygieneRegister() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const [data, setData] = useState<Register | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const generation = useRef(0);
  const lock = useRef(false);

  const load = useCallback(async () => {
    const request = ++generation.current;
    setData(null);
    setError("");
    try {
      const result = await rpc("get_my_food_hygiene_register");
      if (request !== generation.current) return;
      if (
        result.error ||
        result.data?.organization_id !== organizationId ||
        !Array.isArray(result.data.members) ||
        !Array.isArray(result.data.sources)
      ) {
        throw new Error("Register unavailable");
      }
      setData(result.data);
    } catch {
      if (request === generation.current)
        setError("Qualification evidence unavailable. Refresh to retry.");
    }
  }, [organizationId]);
  useEffect(() => {
    if (organizationId && user?.role !== "inspector") void load();
    return () => {
      generation.current += 1;
    };
  }, [load, organizationId, user?.role]);

  const change = (patch: Partial<typeof emptyForm>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setConfirmed(false);
  };

  const write = async (name: string, args: Record<string, unknown>) => {
    if (!data?.can_verify || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await rpc(name, args);
      if (result.error || typeof result.data !== "string") throw new Error("Not confirmed");
      setForm(emptyForm);
      setConfirmed(false);
      setRevoking(null);
      setReason("");
      setMessage("Verified register change saved.");
      await load();
    } catch {
      setError(
        "Change not confirmed. Check the certificate, member, dates and permissions before retrying.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (!organizationId || user?.role === "inspector") return null;
  const sources = data?.sources.filter((source) => source.member_id === form.member) ?? [];
  const canSave = Boolean(
    data?.can_verify &&
    confirmed &&
    form.member &&
    sources.some((source) => source.id === form.document) &&
    form.title.trim().length >= 3 &&
    form.provider.trim().length >= 2 &&
    form.reference.trim().length >= 2 &&
    form.completed &&
    form.renewal &&
    form.completed <= data.day &&
    form.renewal >= form.completed &&
    (!form.expiry || form.expiry >= form.completed),
  );

  return (
    <section className="surface space-y-4 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Food hygiene qualifications</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Business minimum: Level 2 food safety for food handlers. Review all active operational
            members; managers must confirm suitability for each actual role.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          className="btn-secondary min-h-11"
          onClick={() => void load()}
        >
          Refresh register
        </button>
      </header>
      <p className="text-xs text-muted-foreground">
        Internal quizzes are not external qualifications. Formal certificates and universal expiry
        periods are not required by law in every case. Provider expiry and business refresher dates
        are recorded separately.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {!data ? (
        !error && (
          <p role="status" className="text-sm">
            Loading qualification evidence…
          </p>
        )
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            {(["missing", "overdue", "due_soon"] as const).map((status) => (
              <div key={status} className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">{statusLabel[status]}</p>
                <p className="font-display text-2xl">
                  {data.members.filter((member) => member.status === status).length}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Reviewed against {data.day} (UK date). Missing evidence is not a finding that a person
            is untrained; check their source records and supervision.
          </p>
          {data.can_verify && (
            <form
              className="space-y-3 rounded-xl border border-border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!canSave) return;
                void write("record_food_hygiene_qualification", {
                  p_membership_id: form.member,
                  p_document_id: form.document,
                  p_level: Number(form.level),
                  p_title: form.title.trim(),
                  p_provider: form.provider.trim(),
                  p_reference: form.reference.trim(),
                  p_completed_on: form.completed,
                  p_provider_expires_on: form.expiry || null,
                  p_renewal_due_on: form.renewal,
                });
              }}
            >
              <h3 className="font-semibold">Verify a certificate or record renewal</h3>
              <p className="text-xs text-muted-foreground">
                Upload the certificate as a training document assigned to the staff member, wait for
                its security scan and review the actual file in{" "}
                <Link to="/app/documents" className="underline">
                  Documents
                </Link>{" "}
                before confirming.
              </p>
              <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  Staff member
                  <select
                    className="field mt-1"
                    required
                    value={form.member}
                    onChange={(e) => change({ member: e.target.value, document: "" })}
                  >
                    <option value="">Select member</option>
                    {data.members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name} · {member.role}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  Reviewed source certificate
                  <select
                    className="field mt-1"
                    required
                    value={form.document}
                    onChange={(e) => change({ document: e.target.value })}
                  >
                    <option value="">Select clean training file</option>
                    {sources.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  Qualification level
                  <select
                    className="field mt-1"
                    value={form.level}
                    onChange={(e) => change({ level: e.target.value })}
                  >
                    <option value="2">Level 2</option>
                    <option value="3">Level 3</option>
                    <option value="4">Level 4</option>
                  </select>
                </label>
                {(
                  [
                    ["title", "Actual certificate title", 160],
                    ["provider", "Training provider", 160],
                    ["reference", "Certificate reference", 120],
                  ] as const
                ).map(([key, label, maxLength]) => (
                  <label className="block text-sm" key={key}>
                    {label}
                    <input
                      className="field mt-1"
                      required
                      value={form[key]}
                      maxLength={maxLength}
                      onChange={(e) => change({ [key]: e.target.value })}
                    />
                  </label>
                ))}
                {(
                  [
                    ["completed", "Date completed", true],
                    ["expiry", "Provider expiry (if specified)", false],
                    ["renewal", "Business refresher due", true],
                  ] as const
                ).map(([key, label, required]) => (
                  <label className="block text-sm" key={key}>
                    {label}
                    <input
                      className="field mt-1"
                      type="date"
                      required={required}
                      value={form[key]}
                      onChange={(e) => change({ [key]: e.target.value })}
                    />
                  </label>
                ))}
                <label className="flex items-start gap-2 text-sm sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  I reviewed the actual source, staff identity, level, provider and dates, and
                  confirmed that this qualification is suitable for the person's food handling
                  duties.
                </label>
              </fieldset>
              <button type="submit" className="btn-primary min-h-11" disabled={!canSave || busy}>
                {busy ? "Saving…" : "Save verified qualification"}
              </button>
            </form>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {data.members.map((member) => (
              <article key={member.id} className="space-y-2 rounded-xl border border-border p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="font-semibold">
                    {member.name} · {member.role}
                  </h3>
                  <span className="text-xs font-semibold">
                    {statusLabel[member.status] ?? "Review required"}
                  </span>
                </div>
                {member.qualification && (
                  <>
                    <p className="text-sm">
                      Level {member.qualification.level} · {member.qualification.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {member.qualification.provider} · {member.qualification.reference}
                    </p>
                    <p className="text-xs">Completed: {member.qualification.completed_on}</p>
                    <p className="text-xs">
                      Provider expiry: {member.qualification.provider_expires_on ?? "Not specified"}
                    </p>
                    <p className="text-xs">Refresher due: {member.qualification.renewal_due_on}</p>
                    <p className="break-all text-xs text-muted-foreground">
                      Source document: {member.qualification.document_id}
                    </p>
                    {data.can_verify && (
                      <button
                        type="button"
                        disabled={busy}
                        className="btn-secondary min-h-11"
                        onClick={() => {
                          setRevoking(member.qualification!.id);
                          setReason("");
                        }}
                      >
                        Revoke incorrect verification
                      </button>
                    )}
                    {data.can_verify && revoking === member.qualification.id && (
                      <div className="space-y-2">
                        <label className="block text-sm">
                          Revocation reason
                          <textarea
                            className="field mt-1"
                            maxLength={1000}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                          />
                        </label>
                        <button
                          type="button"
                          className="btn-secondary min-h-11"
                          disabled={busy || reason.trim().length < 10}
                          onClick={() =>
                            void write("revoke_food_hygiene_qualification", {
                              p_id: revoking,
                              p_reason: reason.trim(),
                            })
                          }
                        >
                          Confirm revocation
                        </button>
                      </div>
                    )}
                  </>
                )}
                <p className="text-xs text-muted-foreground">
                  {member.history_count} verification record(s) retained, including renewals and
                  revocations.
                </p>
              </article>
            ))}
            {data.members.length === 0 && <p className="text-sm">No visible active members.</p>}
          </div>
        </>
      )}
    </section>
  );
}
