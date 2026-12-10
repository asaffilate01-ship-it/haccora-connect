import { useState } from "react";
import {
  prepareTrainingCode,
  type PreparedTrainingCode,
  type TrainingCodeKind,
} from "@/lib/training-code-preparation";

const OWNER_ORIGIN = "https://app.haccora.co.uk";

export function TrainingCodePreparation() {
  const [kind, setKind] = useState<TrainingCodeKind>("practice");
  const [prepared, setPrepared] = useState<PreparedTrainingCode | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const clear = () => {
    setPrepared(null);
    setConfirmed(false);
    setRevealed(false);
    setError("");
  };

  const prepare = async () => {
    if (
      !confirmed ||
      busy ||
      typeof window === "undefined" ||
      window.location.origin !== OWNER_ORIGIN ||
      !window.isSecureContext
    ) {
      setError("Use the real Haccora owner dashboard on a trusted private device.");
      return;
    }
    setBusy(true);
    setError("");
    setRevealed(false);
    try {
      setPrepared(await prepareTrainingCode(kind));
    } catch {
      setError("Could not prepare a code securely. No access settings have changed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 grid gap-4 text-sm">
      <p className="text-muted-foreground">
        Guided practice and the same-project interactive demo share one private cohort code. The
        optional independent full application uses a separate code. Preparation does not activate or
        send credentials.
      </p>
      <div className="grid gap-2 sm:max-w-lg">
        <label htmlFor="training-code-kind" className="font-semibold">
          Environment
        </label>
        <select
          id="training-code-kind"
          className="field min-h-11 w-full"
          value={kind}
          disabled={busy || Boolean(prepared)}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "practice" || value === "demo") setKind(value);
          }}
        >
          <option value="practice">Guided practice and interactive demo</option>
          <option value="demo">Independent full application (optional)</option>
        </select>
      </div>
      {!prepared && (
        <>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>
              I am using a private device and understand that applying a replacement may invalidate
              previously issued access.
            </span>
          </label>
          <button
            type="button"
            className="btn-secondary min-h-11 w-full sm:w-auto sm:justify-self-start"
            disabled={!confirmed || busy}
            onClick={() => void prepare()}
          >
            {busy ? "Preparing…" : "Prepare private access code"}
          </button>
        </>
      )}
      {prepared && (
        <div className="grid min-w-0 gap-3 rounded-xl border border-border p-4">
          <p role="status" className="font-semibold">
            Candidate code prepared — not active.
          </p>
          <label htmlFor="prepared-training-code" className="text-sm font-semibold">
            Save this code in your password manager
          </label>
          <input
            id="prepared-training-code"
            type={revealed ? "text" : "password"}
            value={prepared.code}
            readOnly
            autoComplete="off"
            spellCheck={false}
            className="field w-full font-mono"
          />
          <button
            type="button"
            className="btn-secondary min-h-11 w-full sm:w-auto sm:justify-self-start"
            onClick={() => setRevealed(!revealed)}
          >
            {revealed ? "Hide code" : "Reveal code"}
          </button>
          {prepared.kind === "practice" && prepared.sql ? (
            <>
              <p className="text-muted-foreground">
                An authorised database operator must review and apply the digest-only statement
                below to the Haccora UK managed database. It will not rotate if an unexpired session
                exists. Check that exactly one row is returned.
              </p>
              <label htmlFor="training-code-sql" className="font-semibold">
                Digest-only database update
              </label>
              <textarea
                id="training-code-sql"
                className="field min-h-40 w-full resize-y font-mono text-xs"
                rows={8}
                readOnly
                value={prepared.sql}
              />
              <a
                href="https://lovable.dev/projects/188611a9-7b63-4bdf-92e4-f188a63fea63"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline underline-offset-4"
              >
                Open Haccora UK managed project
              </a>
            </>
          ) : (
            <p className="text-muted-foreground">
              Store the code as DEMO_TRAINING_CODE in the protected GitHub training environment. The
              independent demo backend must be configured and provisioned before use.
            </p>
          )}
          <a
            href="https://github.com/asaffilate01-ship-it/haccora-connect/settings/environments"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-4"
          >
            Open protected GitHub environments
          </a>
          <p className="text-muted-foreground">
            Practice also requires the protected HACCORA_HOSTED_TRAINING_CODE acceptance secret. Do
            not distribute either code until hosted acceptance passes. Leaving this panel clears the
            prepared code from its component state.
          </p>
          <button
            type="button"
            className="btn-secondary min-h-11 w-full sm:w-auto sm:justify-self-start"
            onClick={clear}
          >
            Clear prepared code
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
