import { z } from "zod";

export const reviewSourceRefs = [
  "haccora:checks",
  "haccora:corrective_actions",
  "haccora:temperature_logs",
  "haccora:incidents",
  "haccora:training_records",
  "haccora:site_safe_methods",
];
const suppliedRefs = new Set(reviewSourceRefs);

const draft = z.unknown().transform((value) => {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  for (const key of ["answer", "summary", "text", "final"]) {
    const text = (value as Record<string, unknown>)[key];
    if (typeof text === "string") return text;
  }
  return "";
});

export const reviewOutput = z.object({
  run: z.object({
    id: z.string(),
    status: z.string(),
    result: draft.optional(),
  }),
  steps: z.array(
    z.object({
      step_no: z.number().int(),
      step_type: z.string(),
      status: z.string().nullish().transform((value) => value ?? "Unknown"),
      source_refs: z.array(z.string()).nullish().transform((value) =>
        value ?? []
      ),
      response: z.unknown().optional(),
    }).transform(({ response, source_refs, ...step }) => {
      const reported = [...new Set(source_refs)];
      const accepted = reported.filter((ref) => suppliedRefs.has(ref));
      const metadata = {
        ...step,
        source_refs: accepted,
        has_unrecognised_refs: reported.length > accepted.length,
      };
      return step.step_type === "final"
        ? { ...metadata, response: draft.parse(response) }
        : metadata;
    }),
  ).nullish().transform((value) => value ?? []),
  proposals: z.array(z.object({
    id: z.string(),
    action_key: z.string(),
    status: z.string(),
    rationale: z.string().nullish().transform((value) => value ?? ""),
  })).nullish().transform((value) => value ?? []),
});
