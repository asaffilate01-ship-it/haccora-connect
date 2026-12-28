import { createFileRoute, Link } from "@tanstack/react-router";
import { AiReviewHistoryPanel } from "@/components/AiReviewHistoryPanel";
import { VoiceReviewDraft } from "@/components/VoiceReviewDraft";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  BrainCircuit,
  CheckCircle2,
  FileSearch2,
  Loader2,
  Network,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { canAccess, type NavKey, useAuth } from "@/lib/auth";
import { inputSnapshot, type InputSnapshot } from "@/lib/ai-input-snapshot";
import { aiReviewPollDelay } from "@/lib/ai-review-poll-delay";
import {
  aiReviewEntries,
  aiReviewNeedsResolution,
  aiReviewPresets,
  aiReviewStatusLabel,
  canStartFromHistory,
  isAiReviewStatus,
  parseAiReviewEntry,
  parseAiReviewHistory,
  resolveReviewDraft,
  decodeReportedReviewSteps,
  reviewQuestionValid,
  type AiReviewEntry,
  type AiReviewKind,
  type AiReviewHistory,
  type SavedAiReview,
} from "@/lib/ai-review-presets";

export const Route = createFileRoute("/app/ai-assistant")({
  validateSearch: (search: Record<string, unknown>): { entry?: AiReviewEntry } => ({
    entry: parseAiReviewEntry(search.entry),
  }),
  component: AiEvidenceAssistant,
});

type BridgeStatus = {
  connected: boolean;
  countryCode: string;
  mode?: string;
  generatedAt?: string;
  entitlements: Record<string, { enabled?: boolean; status?: string }>;
};

type RunPayload = {
  run?: { id?: string; status?: string; result?: unknown };
  steps?: Array<{
    step_no: number;
    step_type: string;
    response?: unknown;
    source_refs?: string[];
    has_unrecognised_refs?: boolean;
    status: string;
  }>;
  proposals?: Array<{
    id: string;
    action_key: string;
    rationale: string;
    status: string;
  }>;
  reviewRequired?: boolean;
};

const evidenceRegisters = new Map<string, { label: string; to: string; nav: NavKey }>([
  ["haccora:checks", { label: "Check records", to: "/app/checks", nav: "checks" }],
  [
    "haccora:corrective_actions",
    { label: "Corrective actions", to: "/app/control-centre", nav: "control" },
  ],
  [
    "haccora:temperature_logs",
    { label: "Temperature logs", to: "/app/temperature", nav: "temperature" },
  ],
  ["haccora:incidents", { label: "Incident records", to: "/app/incidents", nav: "incidents" }],
  ["haccora:training_records", { label: "Training records", to: "/app/training", nav: "training" }],
  [
    "haccora:site_safe_methods",
    { label: "Site safe methods", to: "/app/safe-methods", nav: "haccp" },
  ],
]);

function AiEvidenceAssistant() {
  const { user } = useAuth();
  const { entry } = Route.useSearch();
  if (
    !user?.organizationId ||
    user.serviceStatus !== "active" ||
    !["owner", "manager", "chef"].includes(user.role)
  ) {
    return (
      <p className="p-5 text-sm">
        An authorised owner, manager or chef workspace is required to start an AI evidence review.
      </p>
    );
  }
  const draftKey = entry ?? "general";
  const workspaceKey = `${user.id}:${user.organizationId}:${user.locationId}:${user.role}:${draftKey}`;
  return (
    <WorkspaceAssistant
      key={workspaceKey}
      organizationId={user.organizationId}
      userId={user.id}
      entry={entry}
    />
  );
}

function WorkspaceAssistant({
  organizationId,
  userId,
  entry,
}: {
  organizationId: string;
  userId: string;
  entry?: AiReviewEntry;
}) {
  const { user } = useAuth();
  const [bridge, setBridge] = useState<BridgeStatus | null>(null);
  const initialDraft = entry ? aiReviewEntries[entry] : null;
  const [kind, setKind] = useState<AiReviewKind>(initialDraft?.kind ?? "compliance_question");
  const [question, setQuestion] = useState<string>(initialDraft?.question ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [submittedKind, setSubmittedKind] = useState<AiReviewKind | null>(null);
  const [snapshot, setSnapshot] = useState<InputSnapshot | null>(null);
  const [runId, setRunId] = useState("");
  const [run, setRun] = useState<RunPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [history, setHistory] = useState<AiReviewHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const starting = useRef(false);
  const statusRequest = useRef(0);
  const lifetime = useRef(0);
  const currentRunId = useRef("");
  const readingRun = useRef("");
  const historyRequest = useRef(0);
  const runRequest = useRef(0);
  const scrollToResult = useRef(false);
  const failedReads = useRef(0);
  const runStatus = run?.run?.status ?? "";
  const activeRun = aiReviewNeedsResolution(runStatus);
  const recoveryRequired = historyLoading || !canStartFromHistory(history);
  const pendingStatus = !!runId && !isAiReviewStatus(runStatus);
  const formLocked = busy || activeRun || recoveryRequired || pendingStatus;

  const loadStatus = useCallback(async () => {
    const request = ++statusRequest.current;
    setStatusLoading(true);
    setError("");
    try {
      const result = await supabase.functions.invoke("omniqora-platform", {
        body: { action: "status" },
      });
      if (request !== statusRequest.current) return;
      if (result.error) throw result.error;
      const data = result.data as BridgeStatus | null;
      if (
        !data ||
        data.countryCode !== "GB" ||
        typeof data.connected !== "boolean" ||
        !data.entitlements ||
        typeof data.entitlements !== "object" ||
        Array.isArray(data.entitlements) ||
        (data.connected && data.mode !== "standalone" && data.mode !== "dishbee-addon")
      ) {
        throw new Error("Invalid workspace connection status");
      }
      setBridge(data);
    } catch {
      if (request !== statusRequest.current) return;
      setBridge(null);
      setError("Omniqora status is unavailable. Check the connection before starting a review.");
    } finally {
      if (request === statusRequest.current) setStatusLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    const request = ++historyRequest.current;
    setHistoryLoading(true);
    setHistoryError("");
    setHistory(null);
    try {
      const result = await supabase.functions.invoke("omniqora-platform", {
        body: { action: "ai_recent" },
      });
      if (request !== historyRequest.current) return;
      if (result.error) throw result.error;
      setHistory(parseAiReviewHistory(result.data, { organizationId, userId }));
    } catch {
      if (request === historyRequest.current) {
        setHistoryError(
          "Saved reviews could not be verified. Refresh before starting a new review.",
        );
      }
    } finally {
      if (request === historyRequest.current) setHistoryLoading(false);
    }
  }, [organizationId, userId]);

  const readRun = useCallback(
    async (id: string) => {
      if (!id || currentRunId.current !== id || readingRun.current === id) return;
      readingRun.current = id;
      const request = ++runRequest.current;
      try {
        const result = await supabase.functions.invoke("omniqora-platform", {
          body: { action: "ai_status", runId: id },
        });
        if (currentRunId.current !== id || request !== runRequest.current) return;
        if (result.error) throw result.error;
        const payload = result.data as RunPayload | null;
        if (
          !isAiReviewStatus(payload?.run?.status) ||
          payload?.run?.id !== id ||
          (payload.steps !== undefined && !Array.isArray(payload.steps)) ||
          (payload.proposals !== undefined && !Array.isArray(payload.proposals))
        ) {
          throw new Error("Invalid run status");
        }
        const steps = decodeReportedReviewSteps(payload.steps);
        failedReads.current = 0;
        setRun({
          ...payload,
          steps,
          proposals: payload.proposals?.filter(
            (item) =>
              item &&
              typeof item.id === "string" &&
              typeof item.action_key === "string" &&
              typeof item.rationale === "string" &&
              typeof item.status === "string",
          ),
        });
        setRefreshError("");
        if (!aiReviewNeedsResolution(payload.run.status)) void loadHistory();
      } catch {
        if (currentRunId.current === id && request === runRequest.current) {
          failedReads.current = Math.min(5, failedReads.current + 1);
          setRefreshError(
            "Review status could not be refreshed. Automatic retries slow down after errors.",
          );
        }
      } finally {
        if (readingRun.current === id && request === runRequest.current) readingRun.current = "";
      }
    },
    [loadHistory],
  );

  const resume = (review: SavedAiReview) => {
    if (busy || starting.current || historyLoading || !history) return;
    if (review.runId === runId) {
      void readRun(runId);
      document.getElementById("ai-review-result")?.scrollIntoView({ block: "start" });
      return;
    }
    if (![...history.unresolved, ...history.recent].some((item) => item.runId === review.runId)) {
      return;
    }
    runRequest.current += 1;
    readingRun.current = "";
    currentRunId.current = review.runId;
    failedReads.current = 0;
    setRunId(review.runId);
    setRun(null);
    setSnapshot(null);
    setSubmittedKind(review.kind);
    setConfirmed(false);
    setError("");
    setRefreshError("");
    void readRun(review.runId);
    // The selected result is rendered before scrolling; this also works on phones.
    scrollToResult.current = true;
  };

  async function start() {
    if (
      !confirmed ||
      question.trim().length < 10 ||
      question.trim().length > 3000 ||
      starting.current ||
      statusLoading ||
      activeRun ||
      pendingStatus ||
      historyLoading ||
      !canStartFromHistory(history) ||
      !bridge?.connected ||
      bridge.entitlements?.["haccora.ai-copilot"]?.enabled !== true
    ) {
      return;
    }
    starting.current = true;
    setConfirmed(false);
    setSubmittedKind(kind);
    const scope = lifetime.current;
    setBusy(true);
    setError("");
    setRefreshError("");
    currentRunId.current = "";
    runRequest.current += 1;
    readingRun.current = "";
    failedReads.current = 0;
    setRunId("");
    setSnapshot(null);
    setRun(null);
    try {
      const result = await supabase.functions.invoke("omniqora-platform", {
        body: { action: "ai_start", kind, question: question.trim() },
      });
      if (scope !== lifetime.current) return;
      if (result.error) throw result.error;
      const id = String((result.data as { runId?: unknown } | null)?.runId ?? "");
      if (!id) throw new Error("No run id");
      const status = (result.data as { status?: unknown } | null)?.status;
      if (!isAiReviewStatus(status)) throw new Error("Invalid run status");
      const snapshotResult = inputSnapshot.safeParse(result.data?.inputEvidence);
      setSnapshot(snapshotResult.success ? snapshotResult.data : null);
      currentRunId.current = id;
      setRunId(id);
      setRun({ run: { id, status }, reviewRequired: true });
      void readRun(id);
      void loadHistory();
    } catch {
      if (scope !== lifetime.current) return;
      setError("The AI request could not be confirmed. Review saved runs before trying again.");
      void loadHistory();
    } finally {
      if (scope === lifetime.current) {
        starting.current = false;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    void loadStatus();
    void loadHistory();
    return () => {
      lifetime.current += 1;
      statusRequest.current += 1;
      historyRequest.current += 1;
      runRequest.current += 1;
      currentRunId.current = "";
      readingRun.current = "";
    };
  }, [loadStatus, loadHistory]);

  useEffect(() => {
    if (runId && scrollToResult.current) {
      scrollToResult.current = false;
      document.getElementById("ai-review-result")?.scrollIntoView({ block: "start" });
    }
  }, [runId]);

  useEffect(() => {
    if (!runId || !["queued", "running"].includes(runStatus)) return;
    let disposed = false;
    let polling = false;
    let timer: number | undefined;
    const canPoll = () => !disposed && document.visibilityState === "visible" && navigator.onLine;
    const clearTimer = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
    };
    const schedule = () => {
      clearTimer();
      if (canPoll()) {
        timer = window.setTimeout(() => void poll(), aiReviewPollDelay(failedReads.current));
      }
    };
    async function poll() {
      if (!canPoll() || polling) return;
      polling = true;
      try {
        await readRun(runId);
      } finally {
        polling = false;
        schedule();
      }
    }
    const refreshVisible = () => {
      clearTimer();
      if (canPoll()) void poll();
    };
    schedule();
    document.addEventListener("visibilitychange", refreshVisible);
    window.addEventListener("online", refreshVisible);
    window.addEventListener("offline", refreshVisible);
    return () => {
      disposed = true;
      clearTimer();
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("online", refreshVisible);
      window.removeEventListener("offline", refreshVisible);
    };
  }, [readRun, runId, runStatus]);

  const enabled = (key: string) => bridge?.entitlements?.[key]?.enabled === true;
  const entitlementStatus = (key: string) =>
    statusLoading || !bridge ? null : bridge.connected && enabled(key);
  const sources = useMemo(
    () =>
      Array.from(
        new Set(
          (run?.steps ?? []).flatMap((step) =>
            Array.isArray(step.source_refs)
              ? step.source_refs.filter((ref) => evidenceRegisters.has(ref))
              : [],
          ),
        ),
      ),
    [run],
  );
  const hasUnknownRefs = run?.steps?.some(
    (step) =>
      step.has_unrecognised_refs || step.source_refs?.some((ref) => !evidenceRegisters.has(ref)),
  );
  const { answer, references } = useMemo(
    () => resolveReviewDraft(run?.run?.result, run?.steps ?? []),
    [run],
  );
  const draftSources = references.filter((ref) => evidenceRegisters.has(ref));
  const steps = useMemo(() => [...(run?.steps ?? [])].sort((a, b) => a.step_no - b.step_no), [run]);
  const selectedPreset = aiReviewPresets.find((preset) => preset.kind === kind);

  return (
    <div className="mx-auto max-w-[100rem] space-y-5 p-4 sm:p-6 xl:p-8">
      <header>
        <div className="eyebrow">HACCORA × OMNIQORA</div>
        <h1 className="mt-1">AI evidence assistant</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Reviews use organisation-level counts for records your account can access. Open the source
          registers to verify individual records. Outputs are drafts for competent human review;
          they do not certify compliance or issue a hygiene rating.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatusCard
          icon={<BrainCircuit size={16} />}
          label="AI Copilot"
          active={entitlementStatus("haccora.ai-copilot")}
        />
        <StatusCard
          icon={<FileSearch2 size={16} />}
          label="RAG"
          active={entitlementStatus("haccora.rag")}
        />
        <StatusCard
          icon={<Network size={16} />}
          label="GraphRAG"
          active={entitlementStatus("haccora.graphrag")}
        />
        <StatusCard
          icon={<BookOpenCheck size={16} />}
          label="Regulatory intelligence"
          active={entitlementStatus("haccora.regulatory-intelligence")}
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm text-muted-foreground">
          {statusLoading
            ? "Checking workspace connection…"
            : bridge?.connected
              ? "Omniqora connection verified"
              : bridge
                ? "Omniqora connection inactive"
                : "Omniqora connection unverified"}
        </p>
        <button
          type="button"
          className="btn-secondary px-3 py-2 text-sm"
          disabled={statusLoading || busy}
          onClick={() => void loadStatus()}
        >
          Check connection
        </button>
      </div>

      {!statusLoading && !bridge?.connected && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm flex gap-2">
          <AlertTriangle size={17} className="shrink-0" />
          {bridge
            ? "This workspace has no active Omniqora connection. Central AI is disabled."
            : "Omniqora status could not be verified. Central AI remains disabled until rechecked."}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          {error}
        </div>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="xl:order-2">
          <AiReviewHistoryPanel
            history={history}
            loading={historyLoading}
            error={historyError}
            busy={busy}
            selectedId={runId}
            onRefresh={() => void loadHistory()}
            onResume={resume}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:order-1">
          <section className="surface order-2 space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <h2 className="text-lg">Ask from your evidence</h2>
                <p className="text-xs text-muted-foreground">
                  Your question and an organisation-scoped evidence summary are sent to the
                  configured Omniqora runtime. The summary may cover more than the selected site.
                </p>
              </div>
              <span className="text-xs rounded-full border border-border px-3 py-1">
                {bridge?.mode === "dishbee-addon"
                  ? "Dishbee add-on"
                  : bridge?.mode === "standalone"
                    ? "Standalone Haccora"
                    : "Connection mode unverified"}{" "}
                · UK
              </span>
            </div>

            {initialDraft && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">Suggested draft: {initialDraft.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Edit or replace the question before confirming. Nothing has been submitted.
                  Evidence is organisation-scoped, not limited to your selected premises.
                </p>
              </div>
            )}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Choose a review type</h3>
              <p className="text-xs text-muted-foreground">
                Selecting an example replaces your draft question. It does not start a review.
              </p>
              <div
                role="group"
                aria-label="Review type"
                className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
              >
                {aiReviewPresets.map((preset) => (
                  <button
                    key={preset.kind}
                    type="button"
                    aria-pressed={kind === preset.kind}
                    disabled={formLocked}
                    onClick={() => {
                      setKind(preset.kind);
                      setQuestion(preset.prompt);
                      setConfirmed(false);
                    }}
                    className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition ${
                      kind === preset.kind
                        ? "border-primary bg-primary/5 text-foreground"
                        : "border-border hover:bg-muted"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <section className="rounded-2xl border border-border p-4">
              <h3 className="font-semibold">Prepare a shift handover</h3>
              <p className="my-2 text-sm text-muted-foreground">
                Draft a review question using the existing evidence summary. Check the source
                records before assigning work. You control submission.
              </p>
              <button
                type="button"
                disabled={formLocked}
                className="btn-secondary min-h-12"
                onClick={() => {
                  if (
                    question.trim() &&
                    !window.confirm("Replace this draft with a handover question?")
                  )
                    return;
                  setConfirmed(false);
                  setKind("corrective_action_review");
                  setQuestion(
                    "Draft a shift handover using only the supplied organisation counts. Separate observed evidence, missing information and the next human checks. Prioritise unresolved corrective actions. For each suggested check identify the source register and a reviewer role, never a named person. Do not invent incidents, decide food safety, close tasks, contact suppliers or approve purchases. State which site details are unknown.",
                  );
                }}
              >
                Prepare handover question
              </button>
            </section>
            <label className="block text-sm font-semibold">
              Question
              <textarea
                className="mt-1 min-h-32 w-full rounded-lg border border-border bg-background p-3 font-normal"
                value={question}
                maxLength={3000}
                disabled={formLocked}
                onChange={(event) => {
                  setQuestion(event.target.value);
                  setConfirmed(false);
                }}
                placeholder={selectedPreset?.prompt}
              />
              <span className="mt-1 block text-xs font-normal text-muted-foreground">
                {question.length} / 3000 characters
              </span>
            </label>

            {!formLocked && (
              <VoiceReviewDraft
                onApply={(text) => {
                  setQuestion(text);
                  setConfirmed(false);
                }}
              />
            )}

            <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={formLocked}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="mt-1 shrink-0"
              />
              <span>
                I have reviewed this question and agree to send it with the organisation evidence
                summary. Do not include personal, health or other unnecessary sensitive information.
              </span>
            </label>
            {recoveryRequired && (
              <p role="status" className="text-sm text-muted-foreground">
                {history?.unresolvedCount
                  ? "Continue the unresolved saved reviews before starting another."
                  : "Verify saved reviews before starting another run."}
              </p>
            )}
            <button
              type="button"
              className="btn-primary min-h-11 w-full sm:w-auto px-4 py-2 text-sm inline-flex items-center justify-center gap-2"
              disabled={
                formLocked ||
                !confirmed ||
                statusLoading ||
                !bridge?.connected ||
                !enabled("haccora.ai-copilot") ||
                !reviewQuestionValid(question)
              }
              onClick={() => void start()}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {runStatus === "waiting_review"
                ? "Awaiting human review"
                : activeRun
                  ? "Review in progress"
                  : "Start governed review"}
            </button>
          </section>

          {runId && (
            <section
              id="ai-review-result"
              className="surface order-1 min-w-0 scroll-mt-20 space-y-4 p-4 sm:p-5"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs uppercase text-muted-foreground">
                    Run {runId.slice(0, 8)}
                  </div>
                  <p className="text-sm font-semibold">
                    {aiReviewPresets.find((preset) => preset.kind === submittedKind)?.label ??
                      "Review"}
                  </p>
                  <h2 className="text-lg" role="status">
                    Status: {aiReviewStatusLabel(runStatus)}
                  </h2>
                </div>
                <button
                  className="btn-secondary px-3 py-2 text-sm"
                  onClick={() => void readRun(runId)}
                >
                  Refresh
                </button>
              </div>

              {snapshot ? (
                <details className="rounded-xl border border-border p-3">
                  <summary className="cursor-pointer font-semibold text-sm">
                    Evidence counts sent with this review
                  </summary>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Captured{" "}
                    {new Date(snapshot.generatedAt).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })}{" "}
                    (UK time). Counts cover records you could access across the organisation at that
                    time.
                  </p>
                  <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                    {[
                      [
                        `Uncompleted checks created on ${snapshot.calendarDate}`,
                        snapshot.openChecks,
                      ],
                      ["Open or in-progress corrective actions", snapshot.openCorrectiveActions],
                      [
                        `Temperature exceptions, ${snapshot.temperatureWindow.from} to ${snapshot.temperatureWindow.to}`,
                        snapshot.temperatureExceptions7d,
                      ],
                      ["Incidents awaiting closure", snapshot.openIncidents],
                      [
                        "Training certificates expiring from the review date through day 30",
                        snapshot.trainingDue30d,
                      ],
                      ["Training records with passed expiry dates", snapshot.trainingExpired],
                      ["Training records without an expiry date", snapshot.trainingMissingExpiry],
                      ["Active site safe methods", snapshot.adoptedSafeMethods],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg bg-muted/30 p-3">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="mt-1 font-semibold tabular-nums">
                          {value ?? "Not supplied"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-3 text-xs text-muted-foreground">
                    A missing expiry date needs human verification. It does not establish whether a
                    qualification is valid, expired or current.
                  </p>
                </details>
              ) : (
                <p className="text-sm text-muted-foreground">
                  The original input counts are not stored in the saved review list. They are
                  unavailable for recovered reviews.
                </p>
              )}

              {pendingStatus && !refreshError && (
                <p role="status" className="text-sm text-muted-foreground">
                  Verifying the saved review with the governed runtime…
                </p>
              )}
              {refreshError && (
                <p role="alert" className="text-sm text-muted-foreground">
                  {refreshError}
                </p>
              )}

              {runStatus === "waiting_review" && (
                <p role="status" className="rounded-xl border border-border p-3 text-sm">
                  This review is awaiting an authorised human decision in the governed runtime. No
                  compliance changes are approved here. Refresh after the decision is recorded.
                </p>
              )}

              {["failed", "cancelled", "stale"].includes(runStatus) && (
                <p role="status" className="rounded-xl border border-border p-3 text-sm">
                  The review did not complete successfully. Do not rely on partial output. Check the
                  evidence and connection before starting another review.
                </p>
              )}

              {runStatus === "completed" && !refreshError && answer && (
                <div className="rounded-xl border border-border bg-muted/30 p-4">
                  <h3 className="font-semibold">Draft response</h3>
                  <div className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {answer}
                  </div>
                </div>
              )}

              {runStatus === "completed" && !answer && (
                <p role="status" className="text-sm text-muted-foreground">
                  No readable draft response was returned. Verify the evidence before taking action.
                </p>
              )}

              {!refreshError && steps.length > 0 && (
                <details className="rounded-xl border border-border p-3">
                  <summary className="cursor-pointer font-semibold text-sm">
                    Reported review activity ({steps.length})
                  </summary>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Provider-reported step metadata, not a guarantee that any recommendation is
                    correct.
                  </p>
                  <ol className="mt-3 space-y-2">
                    {steps.map((step, index) => (
                      <li
                        key={`${step.step_no}:${index}`}
                        className="flex flex-wrap items-center justify-between gap-2 text-sm"
                      >
                        <span className="break-words">
                          {step.step_no}. {step.step_type.replaceAll("_", " ")}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {typeof step.status === "string" ? step.status : "Unknown"}
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              )}

              {!refreshError &&
                runStatus === "completed" &&
                answer &&
                draftSources.length === 0 && (
                  <p role="status" className="rounded-xl border p-3 text-sm">
                    No supplied register reference could be tied to this draft. Check the original
                    records before using it.
                  </p>
                )}
              {!refreshError && hasUnknownRefs && (
                <p className="text-sm text-muted-foreground">
                  The provider also reported references outside the supplied evidence registers.
                  Those references could not be verified.
                </p>
              )}
              {!refreshError && sources.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold">Registers reported during this review</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    References are reported by the provider. Check original Haccora evidence before
                    relying on any recommendation.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sources.map((source) => {
                      const register = evidenceRegisters.get(source);
                      if (
                        register &&
                        user &&
                        canAccess(user.role, register.nav, user.inspectorScopes)
                      ) {
                        return (
                          <Link
                            key={source}
                            to={register.to as never}
                            className="btn-secondary min-h-11 px-3 text-sm"
                          >
                            {register.label}
                            {runStatus === "completed" &&
                              draftSources.includes(source) &&
                              " · cited by final step"}
                          </Link>
                        );
                      }
                      return (
                        <span key={source} className="max-w-full break-all px-2 py-1 text-xs">
                          {register?.label} · access restricted
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {!refreshError && (run?.proposals?.length ?? 0) > 0 && (
                <div>
                  <h3 className="text-sm font-semibold">Proposed actions — approval required</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    This interface does not approve or execute proposed actions.
                  </p>
                  <div className="mt-2 space-y-2">
                    {run!.proposals!.map((proposal) => (
                      <div
                        key={proposal.id}
                        className="rounded-lg border border-border p-3 text-sm"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <strong className="break-all">{proposal.action_key}</strong>
                          <span className="text-xs uppercase">{proposal.status}</span>
                        </div>
                        <p className="mt-1 break-words text-muted-foreground">
                          {proposal.rationale}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {runStatus === "completed" && !refreshError && (
                <p className="flex gap-2 text-xs text-muted-foreground">
                  <CheckCircle2 size={14} />
                  Completed by the governed Omniqora runtime. Review the evidence and any proposed
                  action before changing an approved compliance control.
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusCard({
  icon,
  label,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean | null;
}) {
  return (
    <article className="surface p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-2 text-sm font-bold">
        {active === null ? "Unverified" : active ? "Enabled" : "Not enabled"}
      </div>
    </article>
  );
}
