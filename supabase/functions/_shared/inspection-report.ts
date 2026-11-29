/** Text and coverage helpers for the inspection evidence PDF. */
export function reportText(value: unknown): string {
  const text = String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7E]/g, "?")
    .trim();
  return text.length > 500 ? text.slice(0, 500) + " [truncated]" : text;
}

export function reportCoverage(shown: number, total: number): string {
  if (
    !Number.isSafeInteger(shown) || !Number.isSafeInteger(total) || shown < 0 ||
    total < shown
  ) {
    throw new Error("Inspection evidence coverage changed");
  }
  return shown < total
    ? `Showing ${shown} of ${total} visible records (limited sample).`
    : `Showing all ${total} visible records in this section.`;
}

/** Wrap at measured font width, splitting long identifiers rather than clipping them. */
export function wrapReportLine(
  text: string,
  fits: (value: string) => boolean,
): string[] {
  if (!text) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(" ")) {
    const candidate = current ? current + " " + word : word;
    if (fits(candidate)) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = "";
    for (const character of word) {
      if (current && !fits(current + character)) {
        lines.push(current);
        current = "";
      }
      current += character;
    }
  }
  if (current) lines.push(current);
  return lines;
}
