export type VoiceResults = ArrayLike<{
  isFinal: boolean;
  0?: { transcript: string };
}>;

/** Accept only final recognised words. Never truncate a safety-related question silently. */
export function finalVoiceDraft(results: VoiceResults): string | null {
  if (results.length > 100) return null;
  const parts: string[] = [];
  for (let index = 0; index < results.length; index += 1) {
    const item = results[index];
    if (!item?.isFinal) continue;
    const text = item[0]?.transcript;
    if (typeof text !== "string") return null;
    if (text.trim()) parts.push(text.trim());
  }
  const draft = parts.join(" ").replace(/\s+/g, " ").trim();
  return draft.length <= 3000 ? draft : null;
}
