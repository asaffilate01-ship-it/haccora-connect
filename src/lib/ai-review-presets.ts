export const aiReviewPresets = [
  {
    kind: "compliance_question",
    label: "Compliance question",
    prompt:
      "Summarise the recorded evidence relevant to my question and identify gaps, assumptions and points requiring human verification.",
  },
  {
    kind: "inspection_readiness",
    label: "Prepare for an inspection",
    prompt:
      "Identify missing or outdated evidence that should be reviewed before an inspection. Separate observed records from assumptions and suggest a prioritised human review checklist.",
  },
  {
    kind: "allergen_review",
    label: "Allergen and PPDS review",
    prompt:
      "Identify what current recipe and supplier evidence must be verified before reviewing allergen declarations or PPDS labels. Do not infer that any product is allergen-free.",
  },
  {
    kind: "corrective_action_review",
    label: "Corrective-action review",
    prompt:
      "Summarise recorded exceptions and corrective-action evidence. Identify unresolved risks, missing verification and recommended follow-up for an authorised manager.",
  },
  {
    kind: "haccp_review",
    label: "HACCP evidence review",
    prompt:
      "Review the available HACCP-related evidence and highlight gaps in documented controls, monitoring and corrective-action records. Identify limitations without certifying the plan.",
  },
  {
    kind: "regulatory_question",
    label: "Regulatory question",
    prompt:
      "Identify relevant UK food-safety guidance for my question, distinguish source-backed information from uncertainty, and highlight points requiring official or specialist confirmation.",
  },
] as const;

export type AiReviewKind = (typeof aiReviewPresets)[number]["kind"];

export const aiReviewEntries = {
  allergens: {
    kind: "allergen_review",
    label: "Allergen and PPDS preparation",
    question:
      "Prepare a human verification checklist for current supplier specifications, recipe revisions, allergen declarations and PPDS labels. The supplied evidence is an organisation summary; do not infer ingredient or label contents or approve a declaration. Identify missing evidence and refer the reviewer to the source registers.",
  },
  haccp: {
    kind: "haccp_review",
    label: "HACCP evidence preparation",
    question:
      "Draft a human review checklist for documented hazards, critical limits, monitoring, verification and corrective actions. Use only the supplied organisation evidence and mark unavailable hazard, control and site details unknown. Do not set critical limits or certify the plan.",
  },
  inspection: {
    kind: "inspection_readiness",
    label: "Inspection preparation",
    question:
      "Use the available organisation evidence summary to draft a prioritised inspection preparation checklist. Identify unknowns and direct the reviewer to the source registers.",
  },
  training: {
    kind: "corrective_action_review",
    label: "Training evidence review",
    question:
      "Review the supplied training evidence counts and identify renewal or verification follow-up. If past expiry, missing dates or verification details are not supplied, mark them unknown and request a human register review.",
  },
  suppliers: {
    kind: "allergen_review",
    label: "Supplier specification review",
    question:
      "Draft a human review checklist for supplier document versions, product specifications and ingredient changes. Only organisation evidence counts are supplied; supplier identity, document contents, expiry and allergen information are unknown. Do not approve a supplier or infer allergens.",
  },
  assets: {
    kind: "corrective_action_review",
    label: "Equipment evidence review",
    question:
      "Prepare a checklist for authorised staff reviewing equipment schedules, recorded readings and corrective actions. Only organisation evidence counts are supplied. Asset history, sensor status, readings, limits and maintenance dates are unknown. Do not infer equipment safety or close actions.",
  },
  purchasing: {
    kind: "compliance_question",
    label: "Purchasing and stock review",
    question:
      "Prepare a human review checklist for stock ledger reconciliation, goods received, approved suppliers and purchase orders. Only organisation evidence counts are supplied. Stock quantities, prices, purchase orders and demand are unknown. Do not calculate recommendations or create or approve any order.",
  },
  waste: {
    kind: "compliance_question",
    label: "Waste evidence review",
    question:
      "Prepare a human checklist for reviewing recorded waste quantities, reasons, units, known costs and approved stock movements. Only organisation evidence counts are supplied. Actual waste records and quantities are unknown. Do not estimate missing costs or deduct stock.",
  },
  incident: {
    kind: "corrective_action_review",
    label: "Incident follow-up",
    question:
      "Review the supplied incident and corrective-action counts. Suggest a human follow-up checklist without inferring the facts, severity, root cause or closure of individual incidents.",
  },
} as const satisfies Record<string, { kind: AiReviewKind; label: string; question: string }>;

export type AiReviewEntry = keyof typeof aiReviewEntries;

/** Only fixed workflow identifiers may select a draft; never copy arbitrary URL text. */
export function parseAiReviewEntry(value: unknown): AiReviewEntry | undefined {
  return typeof value === "string" && Object.hasOwn(aiReviewEntries, value)
    ? (value as AiReviewEntry)
    : undefined;
}

export function reviewQuestionValid(question: string) {
  const length = question.trim().length;
  return length >= 10 && length <= 3000;
}

/** Render only explicit answer fields, never arbitrary provider objects or debug payloads. */
export function readableReviewAnswer(value: unknown): string {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const record = value as Record<string, unknown>;
  for (const field of ["answer", "summary", "text", "final"]) {
    if (typeof record[field] === "string") return record[field];
  }
  return "";
}

type DraftStep = {
  step_no: number;
  step_type: string;
  status: string;
  response?: unknown;
  source_refs?: string[];
};

export type ReportedReviewStep = DraftStep & { has_unrecognised_refs: boolean };

/** Reject ambiguous provider metadata rather than dropping steps and misattributing citations. */
export function decodeReportedReviewSteps(value: unknown): ReportedReviewStep[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw new Error("Review steps unavailable");
  const seen = new Set<number>();
  return value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Invalid review step");
    }
    const row = item as Record<string, unknown>;
    if (
      typeof row.step_no !== "number" ||
      !Number.isSafeInteger(row.step_no) ||
      row.step_no < 0 ||
      seen.has(row.step_no) ||
      typeof row.step_type !== "string" ||
      !row.step_type.trim() ||
      row.step_type.length > 100 ||
      typeof row.status !== "string" ||
      row.status.length > 100 ||
      (row.has_unrecognised_refs !== undefined && typeof row.has_unrecognised_refs !== "boolean")
    ) {
      throw new Error("Invalid review step");
    }
    seen.add(row.step_no);
    const refs = row.source_refs === undefined ? [] : row.source_refs;
    if (
      !Array.isArray(refs) ||
      refs.length > 100 ||
      refs.some((ref) => typeof ref !== "string" || ref.length > 200)
    ) {
      throw new Error("Invalid review references");
    }
    return {
      step_no: row.step_no,
      step_type: row.step_type,
      status: row.status,
      source_refs: [...new Set(refs as string[])],
      has_unrecognised_refs: row.has_unrecognised_refs === true,
      response: row.step_type === "final" ? readableReviewAnswer(row.response) : undefined,
    };
  });
}

/** Only the final step that produced the displayed text can supply its register references. */
export function resolveReviewDraft(result: unknown, steps: DraftStep[]) {
  const published = readableReviewAnswer(result).trim();
  const finals = steps.filter((step) => step.step_type === "final");
  const latestNumber = finals.reduce((latest, step) => Math.max(latest, step.step_no), -Infinity);
  const latest = finals.filter((step) => step.step_no === latestNumber);
  const final = latest.length === 1 && latest[0].status === "completed" ? latest[0] : undefined;
  const finalText = readableReviewAnswer(final?.response).trim();
  const answer = published || finalText;
  const references =
    answer && answer === finalText && Array.isArray(final?.source_refs)
      ? [...new Set(final.source_refs)]
      : [];
  return { answer, references };
}

/** Match the persisted Omniqora bridge status contract, including required human review. */
export const aiReviewStatuses = [
  "queued",
  "running",
  "waiting_review",
  "completed",
  "failed",
  "cancelled",
  "stale",
] as const;

export type AiReviewStatus = (typeof aiReviewStatuses)[number];

export function isAiReviewStatus(value: unknown): value is AiReviewStatus {
  return typeof value === "string" && aiReviewStatuses.some((status) => status === value);
}

export function aiReviewNeedsResolution(status: string): boolean {
  return ["queued", "running", "waiting_review"].includes(status);
}

export function aiReviewStatusLabel(status: string): string {
  switch (status) {
    case "queued":
      return "Queued";
    case "running":
      return "Review in progress";
    case "waiting_review":
      return "Awaiting authorised human review";
    case "completed":
      return "Draft completed";
    case "failed":
      return "Review failed";
    case "cancelled":
      return "Review cancelled";
    case "stale":
      return "Review expired or stale";
    default:
      return "Status unverified";
  }
}

export const AI_HISTORY_LIMIT = 12;

export type SavedAiReview = {
  runId: string;
  kind: AiReviewKind;
  status: AiReviewStatus;
  createdAt: string;
  updatedAt: string;
};

export type AiReviewHistory = {
  unresolvedCount: number;
  recentCount: number;
  unresolved: SavedAiReview[];
  recent: SavedAiReview[];
};

/** Metadata is not live provider status. Never render arbitrary response fields. */
export function parseAiReviewHistory(
  value: unknown,
  scope: { organizationId: string; userId: string },
): AiReviewHistory {
  const record = (input: unknown): Record<string, unknown> => {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new Error("Invalid saved review metadata");
    }
    return input as Record<string, unknown>;
  };
  const root = record(value);
  const count = (input: unknown): number => {
    if (typeof input !== "number" || !Number.isSafeInteger(input) || input < 0) {
      throw new Error("Invalid saved review count");
    }
    return input;
  };
  if (
    !scope.organizationId ||
    !scope.userId ||
    root.ok !== true ||
    root.scope !== "actor_visible_organization" ||
    root.organizationId !== scope.organizationId ||
    root.requestedBy !== scope.userId
  ) {
    throw new Error("Review scope unavailable");
  }
  const unresolvedCount = count(root.unresolvedCount);
  const recentCount = count(root.recentCount);
  const seen = new Set<string>();
  const timestamp = (input: unknown): input is string =>
    typeof input === "string" &&
    /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(input) &&
    Number.isFinite(Date.parse(input));
  const rows = (input: unknown, expected: number, unresolved: boolean): SavedAiReview[] => {
    if (!Array.isArray(input) || input.length !== Math.min(AI_HISTORY_LIMIT, expected)) {
      throw new Error("Incomplete saved review metadata");
    }
    return input.map((item: unknown) => {
      const row = record(item);
      const preset = aiReviewPresets.find((candidate) => candidate.kind === row.kind);
      if (
        typeof row.runId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.runId) ||
        seen.has(row.runId.toLowerCase()) ||
        !preset ||
        !isAiReviewStatus(row.status) ||
        aiReviewNeedsResolution(row.status) !== unresolved ||
        !timestamp(row.createdAt) ||
        !timestamp(row.updatedAt)
      ) {
        throw new Error("Saved review identity or status unavailable");
      }
      seen.add(row.runId.toLowerCase());
      return {
        runId: row.runId,
        kind: preset.kind,
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });
  };
  return {
    unresolvedCount,
    recentCount,
    unresolved: rows(root.unresolved, unresolvedCount, true),
    recent: rows(root.recent, recentCount, false),
  };
}

export function canStartFromHistory(history: AiReviewHistory | null): boolean {
  return history !== null && history.unresolvedCount === 0;
}
