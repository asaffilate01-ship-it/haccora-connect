export type TrainingAccessRequest = "practice" | "demo";

export function parseTrainingAccessRequest(value: unknown): TrainingAccessRequest | undefined {
  return value === "practice" || value === "demo" ? value : undefined;
}

export function trainingRequestPrefix(access?: TrainingAccessRequest): string {
  if (access === "practice") return "[Guided practice access request] ";
  if (access === "demo") return "[Full application demo access request] ";
  return "";
}

/** Classification is a queue display hint only. An enquiry never grants access. */
export function classifyTrainingEnquiry(
  enquiryType: string,
  message: string | null,
): TrainingAccessRequest | undefined {
  if (enquiryType !== "demo" || !message) return undefined;
  for (const access of ["practice", "demo"] as const) {
    if (message.startsWith(trainingRequestPrefix(access))) return access;
  }
  return undefined;
}
